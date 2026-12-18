// Pure helpers for the data explorer page (#/data): resampling, NFL phase segments, the year-over-year view and
// summary numbers. Port of neural-net-playground/pages/utils/trends_explorer.py, without the charting.
import { fromDay, toDay } from './data'
import { phaseOf, SEASONS, type Phase } from './nfl/calendar'
import type { Series } from './types'

export type Resolution = 'daily' | 'weekly' | 'monthly'

/** A (possibly resampled) slice: `day` is the first day of each bin, `y` the mean over the bin. */
export interface Points {
  day: number[]
  y: number[]
  /** Days averaged into each bin (1 for daily data; partial bins at the edges of a range have fewer). */
  n: number[]
}

const MS_PER_DAY = 86_400_000
const ymd = (day: number) => {
  const d = new Date(day * MS_PER_DAY)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }
}
const dayOf = (y: number, m: number, d = 1) => Date.UTC(y, m, d) / MS_PER_DAY

/** First day of the bin a day falls into: itself, the Monday of its week, or the 1st of its month. */
export function binStart(day: number, res: Resolution): number {
  if (res === 'daily') return day
  if (res === 'weekly') return day - ((((day + 3) % 7) + 7) % 7) // 1970-01-01 was a Thursday, so (day + 3) % 7 is 0 on Mondays
  const { y, m } = ymd(day)
  return dayOf(y, m)
}

/** Rows with from ≤ day ≤ to, averaged per day / week (Mon–Sun) / calendar month. */
export function resample(s: Series, from: number, to: number, res: Resolution): Points {
  const out: Points = { day: [], y: [], n: [] }
  let sum = 0
  for (let i = 0; i < s.day.length; i++) {
    const day = s.day[i]
    if (day < from || day > to || !Number.isFinite(s.y[i])) continue
    const start = binStart(day, res)
    if (out.day.at(-1) !== start) {
      if (out.day.length) out.y[out.y.length - 1] = sum / out.n[out.n.length - 1]
      out.day.push(start)
      out.y.push(0)
      out.n.push(0)
      sum = 0
    }
    sum += s.y[i]
    out.n[out.n.length - 1]++
  }
  if (out.day.length) out.y[out.y.length - 1] = sum / out.n[out.n.length - 1]
  return out
}

/** A run of consecutive days in one NFL phase, both ends inclusive. */
export interface PhaseSegment {
  phase: Phase
  from: number
  to: number
}

/** The NFL phases covering [from, to] as consecutive runs. */
export function phaseSegments(from: number, to: number): PhaseSegment[] {
  const out: PhaseSegment[] = []
  for (let day = from; day <= to; day++) {
    const phase = phaseOf(day)
    const last = out.at(-1)
    if (last && last.phase === phase) last.to = day
    else out.push({ phase, from: day, to: day })
  }
  return out
}

/** Super Bowls and Drafts inside [from, to]. */
export interface CalendarEvent {
  day: number
  kind: 'superBowl' | 'draft'
  label: string
}

export function eventsBetween(from: number, to: number): CalendarEvent[] {
  const out: CalendarEvent[] = []
  for (const s of SEASONS) {
    const draft = toDay(s.draft)
    const sb = toDay(s.superBowl)
    if (draft >= from && draft <= to) out.push({ day: draft, kind: 'draft', label: `NFL Draft ${s.draft.slice(0, 4)}` })
    if (sb >= from && sb <= to) out.push({ day: sb, kind: 'superBowl', label: `${s.superBowlName} (${s.superBowl.slice(0, 4)})` })
  }
  return out.sort((a, b) => a.day - b.day)
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
/** Weekday name of a day (1970-01-01 was a Thursday). */
export const weekdayOf = (day: number) => WEEKDAYS[(((day + 4) % 7) + 7) % 7]

/** Count, mean and peak of the rows in [from, to]. */
export interface Summary {
  days: number
  mean: number
  peak: number
  peakDay: number
}

export function summarize(s: Series, from: number, to: number): Summary | undefined {
  let days = 0
  let sum = 0
  let peak = -Infinity
  let peakDay = from
  for (let i = 0; i < s.day.length; i++) {
    if (s.day[i] < from || s.day[i] > to || !Number.isFinite(s.y[i])) continue
    days++
    sum += s.y[i]
    if (s.y[i] > peak) [peak, peakDay] = [s.y[i], s.day[i]]
  }
  return days ? { days, mean: sum / days, peak, peakDay } : undefined
}

/**
 * Year over year: the NFL year runs from May (after the draft) to the next April, like the original app. Every
 * season is cut into the same slots (weeks counted from May 1, or months), so the seasons line up on one axis.
 */
export const NFL_YEAR_START_MONTH = 4 // May (0-based)
export const WEEKS_PER_YEAR = 52

export interface YoySeason {
  /** Calendar year the NFL year starts in (May). */
  year: number
  /** e.g. "2023/24". */
  label: string
  /** Mean per slot; NaN where the data does not cover the slot. */
  values: number[]
  /** Every slot has data. */
  complete: boolean
  /** Mean over all days of this NFL year in the data. */
  mean: number
}

export interface Yoy {
  res: 'weekly' | 'monthly'
  /** Slots per NFL year: 52 weeks counted from May 1, or 12 months from May. */
  slots: number
  seasons: YoySeason[]
  /** Mean per slot over the complete seasons. */
  average: number[]
}

export const nflYearStart = (day: number) => {
  const { y, m } = ymd(day)
  return m >= NFL_YEAR_START_MONTH ? y : y - 1
}
export const seasonLabel = (year: number) => `${year}/${String(year + 1).slice(-2)}`

/** Slot of a day within its NFL year: week since May 1 (the last few days join week 52), or month since May. */
export function yoySlot(day: number, res: 'weekly' | 'monthly'): number {
  const year = nflYearStart(day)
  if (res === 'monthly') return (ymd(day).m - NFL_YEAR_START_MONTH + 12) % 12
  return Math.min(WEEKS_PER_YEAR - 1, Math.floor((day - dayOf(year, NFL_YEAR_START_MONTH)) / 7))
}

export function yearOverYear(s: Series, res: 'weekly' | 'monthly'): Yoy {
  const slots = res === 'weekly' ? WEEKS_PER_YEAR : 12
  const acc = new Map<number, { sum: number[]; n: number[]; total: number; days: number }>()
  for (let i = 0; i < s.day.length; i++) {
    if (!Number.isFinite(s.y[i])) continue
    const year = nflYearStart(s.day[i])
    let a = acc.get(year)
    if (!a) acc.set(year, (a = { sum: new Array(slots).fill(0), n: new Array(slots).fill(0), total: 0, days: 0 }))
    const k = yoySlot(s.day[i], res)
    a.sum[k] += s.y[i]
    a.n[k]++
    a.total += s.y[i]
    a.days++
  }
  const first = s.day[0]
  const last = s.day[s.day.length - 1]
  const seasons = [...acc.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, a]): YoySeason => ({
      year,
      label: seasonLabel(year),
      values: a.sum.map((v, k) => (a.n[k] ? v / a.n[k] : NaN)),
      // Complete: the data covers the whole May–April year.
      complete: first <= dayOf(year, NFL_YEAR_START_MONTH) && last >= dayOf(year + 1, NFL_YEAR_START_MONTH) - 1,
      mean: a.total / a.days,
    }))
  const full = seasons.filter((x) => x.complete)
  const average = Array.from({ length: slots }, (_, k) => full.reduce((t, x) => t + x.values[k], 0) / Math.max(1, full.length))
  return { res, slots, seasons, average }
}

/** A data value for display or export: at most 2 decimals, without float noise (7.840000000000001 → 7.84). */
export const formatValue = (v: number) => String(Math.round(v * 100) / 100)

/** CSV of the daily rows in [from, to] with their NFL phase (for the download button). */
export function toCsv(s: Series, from: number, to: number, phaseName: (p: Phase) => string): string {
  const lines = ['date,search_interest,nfl_phase']
  for (let i = 0; i < s.day.length; i++) if (s.day[i] >= from && s.day[i] <= to) lines.push(`${fromDay(s.day[i])},${formatValue(s.y[i])},${phaseName(phaseOf(s.day[i]))}`)
  return lines.join('\n') + '\n'
}
