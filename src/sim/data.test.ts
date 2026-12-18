import { describe, expect, it } from 'vitest'
import { fromDay, loadNflTrends, parseSeries, toDay } from './data'

describe('NFL trends data', () => {
  const s = loadNflTrends()

  it('covers 2010-2024 daily without gaps', () => {
    expect(s.ds[0]).toBe('2010-01-01')
    expect(s.ds.at(-1)).toBe('2024-12-31')
    expect(s.y).toHaveLength(5479)
    for (let i = 1; i < s.day.length; i++) expect(s.day[i] - s.day[i - 1]).toBe(1)
  })

  it('stays on the 0-100 Google Trends scale', () => {
    expect(s.y.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)).toBe(true)
    expect(Math.max(...s.y)).toBe(100)
  })
})

describe('date helpers', () => {
  it('round-trips ISO dates across leap days', () => {
    for (const d of ['2012-02-29', '2016-12-31', '1970-01-01']) expect(fromDay(toDay(d))).toBe(d)
    expect(toDay('2024-03-01') - toDay('2024-02-28')).toBe(2)
  })

  it('sorts rows by date', () => {
    expect(parseSeries('ds,y\n2020-01-02,2\n2020-01-01,1\n').y).toEqual([1, 2])
  })
})
