import { describe, expect, it } from 'vitest'
import { fromDay, loadNflTrends, toDay } from './data'
import { binStart, eventsBetween, formatValue, phaseSegments, resample, summarize, toCsv, weekdayOf, WEEKS_PER_YEAR, yearOverYear, yoySlot } from './explore'
import { PHASE_LABEL, phaseOf, SEASONS } from './nfl/calendar'

const s = loadNflTrends()
const first = s.day[0]
const last = s.day.at(-1)!

describe('resample', () => {
  it('keeps daily rows as they are', () => {
    const p = resample(s, first, last, 'daily')
    expect(p.y).toEqual(s.y)
    expect(p.n.every((n) => n === 1)).toBe(true)
  })

  it('averages weeks from Monday to Sunday', () => {
    expect(fromDay(binStart(toDay('2024-09-08'), 'weekly'))).toBe('2024-09-02') // a Sunday → its Monday
    expect(fromDay(binStart(toDay('2024-09-09'), 'weekly'))).toBe('2024-09-09') // a Monday
    const p = resample(s, toDay('2024-09-02'), toDay('2024-09-15'), 'weekly')
    expect(p.day.map(fromDay)).toEqual(['2024-09-02', '2024-09-09'])
    const i = s.ds.indexOf('2024-09-02')
    expect(p.y[0]).toBeCloseTo(s.y.slice(i, i + 7).reduce((a, b) => a + b) / 7, 10)
  })

  it('averages calendar months and keeps the overall mean', () => {
    const p = resample(s, first, last, 'monthly')
    expect(p.day).toHaveLength(15 * 12)
    expect(fromDay(p.day[1])).toBe('2010-02-01')
    expect(p.n[1]).toBe(28)
    const weighted = p.y.reduce((t, v, k) => t + v * p.n[k], 0) / s.y.length
    expect(weighted).toBeCloseTo(s.y.reduce((a, b) => a + b) / s.y.length, 10)
  })
})

describe('phases and events', () => {
  it('cuts a season into consecutive phase runs', () => {
    const segs = phaseSegments(toDay('2023-05-01'), toDay('2024-04-30'))
    expect(segs.map((g) => g.phase)).toEqual(['off', 'pre', 'regular', 'post', 'off'])
    for (let k = 1; k < segs.length; k++) expect(segs[k].from).toBe(segs[k - 1].to + 1)
    expect(fromDay(segs[3].to)).toBe('2024-02-11') // Super Bowl LVIII ends the postseason
  })

  it('lists the Super Bowls and Drafts in a range', () => {
    const ev = eventsBetween(toDay('2024-01-01'), toDay('2024-12-31'))
    expect(ev.map((e) => [e.kind, fromDay(e.day)])).toEqual([
      ['superBowl', '2024-02-11'],
      ['draft', '2024-04-25'],
    ])
    expect(ev[0].label).toContain('LVIII')
  })
})

describe('summary and CSV', () => {
  it('finds the peak of a slice', () => {
    const sum = summarize(s, first, last)!
    expect(sum.days).toBe(5479)
    expect(sum.peak).toBe(100)
    expect(s.y[s.day.indexOf(sum.peakDay)]).toBe(100)
    expect(summarize(s, last + 1, last + 10)).toBeUndefined()
  })

  it('names weekdays', () => {
    expect(weekdayOf(toDay('2024-02-11'))).toBe('Sunday') // Super Bowl LVIII
    expect(weekdayOf(toDay('1969-12-31'))).toBe('Wednesday')
  })

  it('writes one CSV row per day with the phase', () => {
    const csv = toCsv(s, toDay('2024-02-10'), toDay('2024-02-12'), (p) => PHASE_LABEL[p])
    expect(csv.trim().split('\n')).toEqual([
      'date,search_interest,nfl_phase',
      `2024-02-10,${formatValue(s.y[s.ds.indexOf('2024-02-10')])},Postseason`,
      `2024-02-11,${formatValue(s.y[s.ds.indexOf('2024-02-11')])},Postseason`,
      `2024-02-12,${formatValue(s.y[s.ds.indexOf('2024-02-12')])},Off-season`,
    ])
    expect(formatValue(7.840000000000001)).toBe('7.84')
    expect(formatValue(28.000000000000004)).toBe('28')
  })
})

describe('year over year', () => {
  it('lines up NFL years from May to April', () => {
    expect(yoySlot(toDay('2023-05-01'), 'weekly')).toBe(0)
    expect(yoySlot(toDay('2024-04-30'), 'weekly')).toBe(WEEKS_PER_YEAR - 1)
    expect(yoySlot(toDay('2024-04-30'), 'monthly')).toBe(11)
    expect(yoySlot(toDay('2023-09-15'), 'monthly')).toBe(4)
  })

  it('has 14 complete seasons between two partial ones', () => {
    for (const res of ['weekly', 'monthly'] as const) {
      const yoy = yearOverYear(s, res)
      expect(yoy.seasons.map((x) => x.label)).toEqual(Array.from({ length: 16 }, (_, k) => `${2009 + k}/${String(2010 + k).slice(-2)}`))
      expect(yoy.seasons.filter((x) => x.complete).map((x) => x.year)).toEqual(Array.from({ length: 14 }, (_, k) => 2010 + k))
      // 2009/10 only has Jan–Apr 2010, 2024/25 only May–Dec 2024.
      expect(Number.isNaN(yoy.seasons[0].values[0])).toBe(true)
      expect(Number.isNaN(yoy.seasons.at(-1)!.values.at(-1)!)).toBe(true)
      for (const x of yoy.seasons.filter((x) => x.complete)) expect(x.values.every(Number.isFinite)).toBe(true)
      expect(yoy.average).toHaveLength(yoy.slots)
    }
  })

  it('shows the season shape: summer low, autumn/February high', () => {
    const { average } = yearOverYear(s, 'monthly')
    const [may, jun, jul] = average
    const peak = Math.max(...average)
    expect(Math.max(may, jun, jul)).toBeLessThan(peak / 2)
    expect([4, 5, 6, 7, 8, 9]).toContain(average.indexOf(peak)) // Sep–Feb
  })
})

// The data page's texts (src/content/data.ts) describe these patterns; checked here so the text cannot drift.
describe('what the data page says about the data', () => {
  const y = (day: number) => s.y[s.day.indexOf(day)]

  it('the busiest day of every NFL year is a Sunday in season', () => {
    for (const season of SEASONS.filter((x) => x.season >= 2010 && x.season <= 2023)) {
      const a = toDay(season.draft)
      const b = toDay(SEASONS.find((x) => x.season === season.season + 1)!.draft)
      const sum = summarize(s, a, b - 1)!
      expect(weekdayOf(sum.peakDay), season.draft).toBe('Sunday')
      expect(['regular', 'post'], season.draft).toContain(phaseOf(sum.peakDay))
    }
  })

  it('the bump comes the day after the Super Bowl and the day after the first Draft day', () => {
    for (const season of SEASONS) {
      const sb = toDay(season.superBowl)
      const draft = toDay(season.draft)
      if (sb + 1 <= last) expect(y(sb + 1), season.superBowl).toBeGreaterThan(y(sb))
      if (draft >= first && draft + 1 <= last) expect(y(draft + 1), season.draft).toBeGreaterThan(y(draft))
    }
  })
})
