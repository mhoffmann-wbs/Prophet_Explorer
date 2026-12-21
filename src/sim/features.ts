import holidaysJson from '../data/country_holidays.json'
import { toDay } from './data'
import { DRAFT_DATES, phaseOf, SUPER_BOWL_DATES, type Phase } from './nfl/calendar'
import type { Country, FeatureColumn, ProphetConfig, SeasonalityMode } from './types'

// Prophet's design matrix ("seasonal features"), built the way prophet/forecaster.py does it:
// seasonalities in the order they were added, then holiday columns sorted by name, then extra regressors.

export const REGRESSOR = 'nfl_season_regressor'

interface Seasonality {
  name: string
  period: number
  order: number
  priorScale: number
  /** Conditional seasonality: features are 0 on days where this is false. */
  condition?: (phase: Phase) => boolean
}

interface HolidayOccurrence {
  name: string
  day: number
  lower: number
  upper: number
}

export interface ModelSpec {
  mode: SeasonalityMode
  seasonalities: Seasonality[]
  /** Every occurrence of every holiday the model knows (custom NFL events + country holidays). */
  holidays: HolidayOccurrence[]
  /** Holiday names seen in training, in Prophet's order: custom events first, then country holidays. */
  holidayNames: string[]
  regressor?: { priorScale: number; mu: number; std: number; value: (phase: Phase) => number }
  columns: FeatureColumn[]
}

/** Prophet's holiday calendar per country: [date, name] pairs, 2009–2030. */
export const COUNTRY_HOLIDAYS = holidaysJson.countries as Record<Country, [string, string][]>

const onSeason = (p: Phase) => p === 'regular' || p === 'post'

export function seasonalitiesOf(c: ProphetConfig): Seasonality[] {
  const ps = c.seasonalityPriorScale
  const list: Seasonality[] = []
  if (c.yearly.on) list.push({ name: 'yearly', period: 365.25, order: c.yearly.fourier, priorScale: ps })
  const w = c.weekly
  if (w.on && !w.conditional) list.push({ name: 'weekly', period: 7, order: w.fourier, priorScale: ps })
  else if (w.on) {
    // With its own postseason pattern, "in-season" shrinks to the regular season (as in the original app).
    const inSeason = w.postseason ? (p: Phase) => p === 'regular' : onSeason
    list.push({ name: 'weekly_on_season', period: 7, order: w.fourier, priorScale: ps, condition: inSeason })
    if (w.preseason) list.push({ name: 'weekly_pre_season', period: 7, order: w.fourier, priorScale: ps, condition: (p) => p === 'pre' })
    if (w.postseason) list.push({ name: 'weekly_post_season', period: 7, order: w.fourier, priorScale: ps, condition: (p) => p === 'post' })
    list.push({ name: 'weekly_off_season', period: 7, order: 3, priorScale: ps, condition: (p) => p === 'off' })
  }
  return list
}

/** Value of the season regressor before standardisation. */
export function regressorValue(c: ProphetConfig, phase: Phase): number {
  return phase === 'regular' ? 1 : phase === 'post' ? c.regressor.postseason : phase === 'pre' ? c.regressor.preseason : 0
}

/** Builds the model layout from the config and the training days (holiday names and regressor scaling depend on them). */
export function buildSpec(c: ProphetConfig, trainDays: number[], trainPhases: Phase[]): ModelSpec {
  const mode = c.seasonalityMode
  const seasonalities = seasonalitiesOf(c)

  const holidays: HolidayOccurrence[] = []
  const holidayNames: string[] = []
  for (const [name, ev, dates] of [
    ['superbowl', c.superBowl, SUPER_BOWL_DATES],
    ['nfl_draft', c.draft, DRAFT_DATES],
  ] as const) {
    if (!ev.on) continue
    holidayNames.push(name)
    for (const d of dates) holidays.push({ name, day: toDay(d), lower: -ev.lower, upper: ev.upper })
  }
  if (c.countryHolidays) {
    // Prophet takes the country's holidays of the training years; names that only occur later are never fitted.
    const first = new Date(trainDays[0] * 86_400_000).getUTCFullYear()
    const last = new Date(trainDays[trainDays.length - 1] * 86_400_000).getUTCFullYear()
    const seen = new Set<string>()
    for (const [ds, name] of COUNTRY_HOLIDAYS[c.countryHolidays]) {
      const year = Number(ds.slice(0, 4))
      if (year >= first && year <= last) seen.add(name)
    }
    for (const [ds, name] of COUNTRY_HOLIDAYS[c.countryHolidays]) {
      if (seen.has(name)) holidays.push({ name, day: toDay(ds), lower: 0, upper: 0 })
    }
    holidayNames.push(...[...seen].filter((n) => !holidayNames.includes(n)))
  }

  let regressor: ModelSpec['regressor']
  if (c.regressor.on) {
    const values = trainPhases.map((p) => regressorValue(c, p))
    const unique = new Set(values)
    const binary = unique.size === 2 && unique.has(0) && unique.has(1)
    let mu = 0
    let std = 1
    if (unique.size >= 2 && !binary) {
      mu = values.reduce((a, b) => a + b, 0) / values.length
      std = Math.sqrt(values.reduce((a, v) => a + (v - mu) ** 2, 0) / (values.length - 1))
    }
    regressor = { priorScale: c.regressor.priorScale, mu, std, value: (p) => regressorValue(c, p) }
  }

  const columns: FeatureColumn[] = []
  for (const s of seasonalities) {
    for (let j = 1; j <= 2 * s.order; j++) columns.push({ name: `${s.name}_delim_${j}`, component: s.name, mode, priorScale: s.priorScale })
  }
  const holidayCols = new Set<string>()
  for (const h of holidays) {
    for (let o = h.lower; o <= h.upper; o++) holidayCols.add(holidayColumn(h.name, o))
  }
  // Python's sorted(): plain code-point order, so '+' sorts before '-'.
  for (const name of [...holidayCols].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    columns.push({ name, component: name.split('_delim_')[0], mode, priorScale: c.holidaysPriorScale })
  }
  if (regressor) columns.push({ name: REGRESSOR, component: REGRESSOR, mode, priorScale: regressor.priorScale })

  return { mode, seasonalities, holidays, holidayNames, regressor, columns }
}

const holidayColumn = (name: string, offset: number) => `${name}_delim_${offset >= 0 ? '+' : '-'}${Math.abs(offset)}`

/** Design matrix X (row-major, rows × columns) for the given days. */
export function designMatrix(spec: ModelSpec, days: number[], phases: Phase[] = days.map(phaseOf)): Float64Array {
  const n = days.length
  const K = spec.columns.length
  const X = new Float64Array(n * K)
  let col = 0
  for (const s of spec.seasonalities) {
    for (let i = 0; i < n; i++) {
      if (s.condition && !s.condition(phases[i])) continue
      // Prophet's t here is days since the epoch, not the scaled model time.
      const x = (2 * Math.PI * days[i]) / s.period
      for (let o = 0; o < s.order; o++) {
        X[i * K + col + 2 * o] = Math.sin((o + 1) * x)
        X[i * K + col + 2 * o + 1] = Math.cos((o + 1) * x)
      }
    }
    col += 2 * s.order
  }
  const colIndex = new Map(spec.columns.map((c, j) => [c.name, j]))
  const rowOf = new Map(days.map((d, i) => [d, i]))
  for (const h of spec.holidays) {
    for (let o = h.lower; o <= h.upper; o++) {
      const i = rowOf.get(h.day + o)
      if (i !== undefined) X[i * K + colIndex.get(holidayColumn(h.name, o))!] = 1
    }
  }
  if (spec.regressor) {
    const r = spec.regressor
    const j = K - 1
    for (let i = 0; i < n; i++) X[i * K + j] = (r.value(phases[i]) - r.mu) / r.std
  }
  return X
}

/**
 * Columns of each output component, like Prophet's component_cols: one per seasonality / holiday / regressor,
 * plus the groups `holidays`, `additive_terms`, `multiplicative_terms` and `extra_regressors_<mode>`.
 * Also returns the component names per mode (Prophet's component_modes).
 */
export function componentGroups(spec: ModelSpec): {
  groups: Record<string, number[]>
  modes: Record<SeasonalityMode, string[]>
} {
  const groups: Record<string, number[]> = {}
  const add = (name: string, j: number) => (groups[name] ??= []).push(j)
  spec.columns.forEach((c, j) => add(c.component, j))
  const holidaySet = new Set(spec.holidayNames)
  spec.columns.forEach((c, j) => holidaySet.has(c.component) && add('holidays', j))
  const modes: Record<SeasonalityMode, string[]> = { additive: [], multiplicative: [] }
  const base = [...new Set(spec.columns.map((c) => c.component))]
  for (const m of ['additive', 'multiplicative'] as const) {
    const names = base.filter((name) => spec.columns.find((c) => c.component === name)!.mode === m)
    modes[m].push(...names)
    groups[`${m}_terms`] = spec.columns.flatMap((c, j) => (c.mode === m ? [j] : []))
    const regs = spec.columns.flatMap((c, j) => (c.mode === m && c.component === REGRESSOR ? [j] : []))
    if (regs.length) groups[`extra_regressors_${m}`] = regs
    modes[m].push(`${m}_terms`, `extra_regressors_${m}`)
  }
  modes[spec.mode].push('holidays')
  return { groups, modes }
}
