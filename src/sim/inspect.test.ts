import { describe, expect, it } from 'vitest'
import { fixture } from './__fixtures__'
import { toDay } from './data'
import { changepointRangeEnd, changepointRates, countryHolidayEffects, eventEffects, harmonics } from './inspect'
import { runProphet } from './prophet'
import { SUPER_BOWL_DATES } from './nfl/calendar'
import { fitFixture } from './testkit'

const additive = () => fitFixture(fixture('setup-4-events'))
const multiplicative = () => fitFixture(fixture('setup-8-multiplicative'))

describe('inspectors', () => {
  it('Fourier harmonics add up to the seasonal component', () => {
    for (const r of [additive(), multiplicative()]) {
      const days = r.day.slice(0, 800)
      const h = harmonics(r, 'yearly', days)
      expect(h).toHaveLength(r.config.yearly.fourier)
      days.forEach((_, i) => expect(h.reduce((s, x) => s + x.values[i], 0)).toBeCloseTo(r.components.yearly[i], 9))
      for (const x of h) expect(Math.max(...x.values.map(Math.abs))).toBeLessThanOrEqual(x.amplitude + 1e-12)
    }
  })

  it('conditional weekly harmonics match the component on days where the condition holds', () => {
    const r = multiplicative()
    const i = r.ds.indexOf('2023-10-01') // a regular-season Sunday
    const h = harmonics(r, 'weekly_on_season', [r.day[i]])
    expect(h.reduce((s, x) => s + x.values[0], 0)).toBeCloseTo(r.components.weekly_on_season[i], 9)
  })

  it('changepoint slopes match the fitted trend', () => {
    const r = additive()
    const { changepoints } = changepointRates(r)
    expect(changepoints).toHaveLength(25)
    // After the last changepoint the trend is a straight line with the last slope.
    const n = r.nTrain
    const slope = ((r.trend[n - 1] - r.trend[n - 101]) / 100) * 365.25
    expect(changepoints[24].slope).toBeCloseTo(slope, 6)
    expect(changepoints[24].day).toBeLessThanOrEqual(changepointRangeEnd(r))
    expect(changepoints.map((c) => c.ds)).toEqual(r.changepoints.map((c) => c.ds))
  })

  it('event effects are the component on each day of the window', () => {
    for (const r of [additive(), multiplicative()]) {
      const effects = eventEffects(r, 'superbowl')
      expect(effects.map((e) => e.offset)).toEqual([-1, 0, 1])
      const sb = toDay(SUPER_BOWL_DATES.find((d) => d.startsWith('2020'))!)
      for (const e of effects) expect(e.effect).toBeCloseTo(r.components.superbowl[r.day.indexOf(sb + e.offset)], 9)
    }
  })

  it('country holiday effects are the component on every date of the holiday', () => {
    const r = runProphet({ ...fixture('setup-4-events').config, countryHolidays: 'US' } as never)
    const effects = countryHolidayEffects(r)
    expect(effects.map((e) => e.name).sort()).toEqual(r.holidayNames.filter((n) => n !== 'superbowl' && n !== 'nfl_draft').sort())
    expect(effects[0].name).toBe("New Year's Day")
    for (const e of effects) for (const d of e.days) expect(r.components[e.name][r.day.indexOf(d)]).toBeCloseTo(e.effect, 9)
  })
})
