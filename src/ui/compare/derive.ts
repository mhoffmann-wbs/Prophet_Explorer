// Display values for the A/B compare page, derived from two FitResults (no model logic: they only read the fits).
import { REGRESSOR } from '../../sim/features'
import { phaseOf } from '../../sim/nfl/calendar'
import type { FitResult } from '../../sim/types'

export const BLOCKS = ['trend', 'yearly', 'weekly', 'events', 'holidays', 'regressor'] as const
export type Block = (typeof BLOCKS)[number]

const NFL_EVENTS = ['superbowl', 'nfl_draft']

/** Component columns that make up a building block in this fit (empty when the block is off). */
function componentsOf(r: FitResult, block: Exclude<Block, 'trend'>): string[] {
  const names = Object.keys(r.components)
  if (block === 'yearly') return names.filter((n) => n === 'yearly')
  if (block === 'weekly') return names.filter((n) => n.startsWith('weekly'))
  if (block === 'events') return NFL_EVENTS.filter((n) => n in r.components)
  if (block === 'holidays') return r.holidayNames.filter((n) => !NFL_EVENTS.includes(n) && n in r.components)
  return names.filter((n) => n === REGRESSOR)
}

/**
 * A block's contribution to the forecast in points, per row. Multiplicative components are a share of the trend
 * (Prophet's convention), so they are multiplied by the trend: that makes an additive and a multiplicative model
 * comparable. Undefined when the block is off in this fit.
 */
export function contribution(r: FitResult, block: Block): number[] | undefined {
  if (block === 'trend') return r.trend
  const names = componentsOf(r, block)
  if (!names.length) return undefined
  const mult = new Set(r.modes.multiplicative)
  return r.trend.map((t, i) => names.reduce((s, n) => s + r.components[n][i] * (mult.has(n) ? t : 1), 0))
}

/** Mean absolute value of xs over rows [from, to). */
export function meanAbs(xs: ArrayLike<number>, from: number, to: number): number {
  let s = 0
  for (let i = from; i < to; i++) s += Math.abs(xs[i])
  return to > from ? s / (to - from) : NaN
}

/** True when both fits cover the same rows (same data, same validation window or horizon). */
export const aligned = (a: FitResult, b: FitResult) => a.nTrain === b.nTrain && a.day.length === b.day.length

/** Validation mode: on how many held-out days B's absolute error is smaller than A's (ties count for neither). */
export function daysBetter(a: FitResult, b: FitResult): { b: number; a: number; total: number } {
  let wa = 0
  let wb = 0
  for (let i = a.nTrain; i < a.day.length; i++) {
    const ea = Math.abs(a.y[i] - a.yhat[i])
    const eb = Math.abs(b.y[i] - b.yhat[i])
    if (eb < ea) wb++
    else if (ea < eb) wa++
  }
  return { a: wa, b: wb, total: a.day.length - a.nTrain }
}

/**
 * Validation mode: |error A| − |error B| per held-out day, as a centred rolling mean over `window` days.
 * Positive: B is closer to the data there; negative: A is.
 */
export function errorGap(a: FitResult, b: FitResult, window = 7): number[] {
  const raw: number[] = []
  for (let i = a.nTrain; i < a.day.length; i++) raw.push(Math.abs(a.y[i] - a.yhat[i]) - Math.abs(b.y[i] - b.yhat[i]))
  const half = Math.floor(window / 2)
  return raw.map((_, i) => {
    const lo = Math.max(0, i - half)
    const hi = Math.min(raw.length, i + half + 1)
    let s = 0
    for (let k = lo; k < hi; k++) s += raw[k]
    return s / (hi - lo)
  })
}

/** Forecast mode: mean |yhat A − yhat B| over the horizon, in points. */
export function forecastGap(a: FitResult, b: FitResult): number {
  let s = 0
  for (let i = a.nTrain; i < a.day.length; i++) s += Math.abs(a.yhat[i] - b.yhat[i])
  return s / Math.max(1, a.day.length - a.nTrain)
}

/** Highest yhat in the window or horizon, and its row. */
export function peak(r: FitResult): { value: number; i: number } {
  let best = { value: -Infinity, i: r.nTrain }
  for (let i = r.nTrain; i < r.day.length; i++) if (r.yhat[i] > best.value) best = { value: r.yhat[i], i }
  return best
}

/** Monday = 0 (1970-01-01, day 0, was a Thursday). */
const weekdayOf = (day: number) => (day + 3) % 7

/**
 * Average value per weekday (Mon…Sun) over rows [from, to), split into in-season days (regular season and playoffs)
 * and off-season days (incl. the preseason). Used for the weekly block, whose daily zigzag is unreadable over a year.
 */
export function weekdayProfile(xs: number[], days: number[], from: number, to: number): { season: number[]; off: number[] } {
  const acc = { season: [new Array(7).fill(0), new Array(7).fill(0)], off: [new Array(7).fill(0), new Array(7).fill(0)] }
  for (let i = from; i < to; i++) {
    const p = phaseOf(days[i])
    const g = p === 'regular' || p === 'post' ? acc.season : acc.off
    g[0][weekdayOf(days[i])] += xs[i]
    g[1][weekdayOf(days[i])]++
  }
  const avg = ([sum, n]: number[][]) => sum.map((s, w) => (n[w] ? s / n[w] : NaN))
  return { season: avg(acc.season), off: avg(acc.off) }
}
