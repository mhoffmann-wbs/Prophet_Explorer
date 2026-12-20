import { describe, expect, it } from 'vitest'
import { runProphet } from './prophet'
import { SETUPS } from './setups'
import { fixture } from './__fixtures__'
import { fitFixture } from './testkit'
import type { FitResult } from './types'

// Claims of BAND_SPLIT (src/content/model.ts): on this series the uncertainty band is almost all noise, and
// only a very flexible trend over a long horizon makes it fan out. Real Prophet 1.6.0 agrees (setup 4, forecast
// mode: flexibility 0.5 widens the band from 19.5 to 67 points after 5 years, 65 of them from the trend).

const last = (r: FitResult) => r.ds.length - 1
const width = (r: FitResult, i: number) => r.yhatUpper[i] - r.yhatLower[i]
const trendWidth = (r: FitResult, i: number) => r.trendOnlyUpper[i] - r.trendOnlyLower[i]

describe('the uncertainty band', () => {
  it.each(SETUPS.map((s) => s.id))('%s: the trend adds under 2 points to a 10–28 point band after a year', (id) => {
    const r = fitFixture(fixture(id))
    const w = width(r, last(r))
    expect(trendWidth(r, last(r))).toBeLessThan(2)
    expect(w).toBeGreaterThan(10)
    expect(w).toBeLessThan(29)
  })

  it('fans out with trend flexibility 0.5 and a 5-year forecast, almost all from the trend', () => {
    const base = SETUPS.find((s) => s.id === 'setup-4-events')!.config
    const r = runProphet({ ...base, validation: false, periods: 1825, changepointPriorScale: 0.5 })
    const end = last(r)
    expect(width(r, end)).toBeGreaterThan(3 * width(r, 0))
    expect(trendWidth(r, end)).toBeGreaterThan(0.9 * width(r, end))
  })
})
