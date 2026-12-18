import csv from '../data/nfl_daily_trends.csv?raw'
import type { Series } from './types'

const MS_PER_DAY = 86_400_000

/** YYYY-MM-DD → days since 1970-01-01 (UTC). */
export function toDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / MS_PER_DAY
}

/** Days since 1970-01-01 → YYYY-MM-DD. */
export function fromDay(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10)
}

/** Parses a `ds,y` CSV (header row first) into a series sorted by date. */
export function parseSeries(text: string): Series {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [ds, y] = line.split(',')
      return { ds, day: toDay(ds), y: Number(y) }
    })
    .sort((a, b) => a.day - b.day)
  return { ds: rows.map((r) => r.ds), day: rows.map((r) => r.day), y: rows.map((r) => r.y) }
}

let cached: Series | undefined

/** Daily Google search interest for "NFL", 2010-01-01 to 2024-12-31 (0–100). */
export function loadNflTrends(): Series {
  return (cached ??= parseSeries(csv))
}
