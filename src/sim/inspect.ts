// Inspector data for the playgrounds, derived from a FitResult: Fourier waves, changepoint rates, event and holiday
// effects.
// Pure functions of the fitted parameters, so the UI never redoes model maths. inspect.test.ts checks that each one
// adds back up to the component the engine computed.
import { toDay } from './data'
import { COUNTRY_HOLIDAYS, seasonalitiesOf } from './features'
import type { FitResult } from './types'

/** Data units per fitted unit: points for additive components, a share of the trend for multiplicative ones. */
const unit = (r: FitResult, component: string) => (r.modes.multiplicative.includes(component) ? 1 : r.scaling.yScale)

export interface Harmonic {
  /** 1 = one full wave per period, 2 = two waves, … */
  order: number
  /** Height of the wave (half its peak-to-trough range), in the component's unit. */
  amplitude: number
  /** The wave's value on each of the given days. */
  values: number[]
}

/**
 * One sine/cos pair per Fourier order of a seasonality: β_sin·sin(2πnt/P) + β_cos·cos(2πnt/P), with t in days since the
 * epoch, as in Prophet. Summed over all orders they give the seasonality's component (where its condition holds).
 */
export function harmonics(r: FitResult, name: string, days: ArrayLike<number>): Harmonic[] {
  const s = seasonalitiesOf(r.config).find((x) => x.name === name)
  if (!s) return []
  const first = r.columns.findIndex((c) => c.component === name)
  const f = unit(r, name)
  return Array.from({ length: s.order }, (_, o) => {
    const bs = r.params.beta[first + 2 * o]
    const bc = r.params.beta[first + 2 * o + 1]
    const values = Array.from(days, (d) => {
      const x = ((o + 1) * 2 * Math.PI * d) / s.period
      return f * (bs * Math.sin(x) + bc * Math.cos(x))
    })
    return { order: o + 1, amplitude: f * Math.hypot(bs, bc), values }
  })
}

export interface ChangepointRate {
  ds: string
  /** Days since the epoch. */
  day: number
  /** Change of the trend's slope here, in points per year (linear growth; for logistic it is the change of the growth rate). */
  change: number
  /** The slope from here on (until the next changepoint), in points per year. */
  slope: number
}

/** Trend slopes in data units: the starting slope and the change at each potential changepoint. */
export function changepointRates(r: FitResult): { start: number; changepoints: ChangepointRate[] } {
  const perYear = (v: number) => (v * r.scaling.yScale * 365.25) / r.scaling.tScaleDays
  let slope = perYear(r.params.k)
  const start = slope
  const changepoints = r.changepoints.map((cp) => {
    const change = perYear(cp.delta)
    slope += change
    return { ds: cp.ds, day: r.scaling.startDay + Math.round(cp.t * r.scaling.tScaleDays), change, slope }
  })
  return { start, changepoints }
}

/** Last training day on which a changepoint may sit (the end of the changepoint range). */
export function changepointRangeEnd(r: FitResult): number {
  return r.day[Math.max(0, Math.floor(r.nTrain * r.config.changepointRange) - 1)]
}

/** The fitted effect of each day of an event's window (offset 0 = the event day), in the component's unit. */
export function eventEffects(r: FitResult, name: string): { offset: number; effect: number }[] {
  const f = unit(r, name)
  return r.columns
    .flatMap((c, j) => (c.component === name ? [{ offset: Number(c.name.split('_delim_')[1]), effect: f * r.params.beta[j] }] : []))
    .sort((a, b) => a.offset - b.offset)
}

export interface HolidayEffect {
  name: string
  /** The fitted effect on the holiday's date (country holidays have a one-day window), in the component's unit. */
  effect: number
  /** Every date of the holiday in the model's rows (training and validation / forecast), as days since the epoch. */
  days: number[]
}

/** The fitted effect of each country holiday, in calendar order (by the date of its first occurrence in the year). */
export function countryHolidayEffects(r: FitResult): HolidayEffect[] {
  const country = r.config.countryHolidays
  if (!country) return []
  const first = r.day[0]
  const last = r.day[r.day.length - 1]
  const byName = new Map<string, number[]>()
  for (const [ds, name] of COUNTRY_HOLIDAYS[country]) {
    const d = toDay(ds)
    if (d >= first && d <= last && r.holidayNames.includes(name)) byName.set(name, [...(byName.get(name) ?? []), d])
  }
  const dayOfYear = (d: number) => (d - Date.UTC(new Date(d * 86_400_000).getUTCFullYear(), 0, 1) / 86_400_000)
  return [...byName]
    .map(([name, days]) => ({ name, days, effect: eventEffects(r, name).find((e) => e.offset === 0)?.effect ?? 0 }))
    .sort((a, b) => dayOfYear(a.days[0]) - dayOfYear(b.days[0]))
}
