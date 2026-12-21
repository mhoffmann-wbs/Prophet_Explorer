// Claims of the building-block texts (src/content/blocks.ts) that are new with the weekly Fourier mode and the
// holidays playground, and of the "Public holidays" pair in src/content/compare.ts, checked on the engine. The other
// playgrounds' claims are in PLAN.md (M6).
import { describe, expect, it } from 'vitest'
import { countryHolidayEffects } from './inspect'
import { runProphet } from './prophet'
import { setupById } from './setups'
import { COUNTRIES, type FitResult, type ProphetConfig } from './types'

const cache = new Map<string, FitResult>()
const fit = (c: ProphetConfig) => {
  const key = JSON.stringify(c)
  if (!cache.has(key)) cache.set(key, runProphet(c))
  return cache.get(key)!
}
const S3 = setupById('setup-3-weekly')!.config
const S4 = setupById('setup-4-events')!.config
const weekly = (fourier: number) => fit({ ...S3, weekly: { ...S3.weekly, fourier } })
const country = (c: ProphetConfig['countryHolidays'], holidaysPriorScale = S4.holidaysPriorScale) => fit({ ...S4, countryHolidays: c, holidaysPriorScale })

describe('weekly Fourier terms', () => {
  it('orders 1 and 2 are too few waves for the weekly shape', () => {
    expect(weekly(1).metrics.mae!).toBeGreaterThan(weekly(2).metrics.mae! + 0.1)
    expect(weekly(2).metrics.mae!).toBeGreaterThan(weekly(3).metrics.mae! + 0.1)
  })

  it('orders above 3 fit the same model on daily data (7 days need only 3 waves)', () => {
    const three = weekly(3)
    for (const o of [4, 5, 6]) {
      const r = weekly(o)
      expect(r.metrics.mae!).toBeCloseTo(three.metrics.mae!, 2)
      expect(r.metrics.trainMae).toBeCloseTo(three.metrics.trainMae, 2)
      // Same weekly component on every day.
      for (let i = 0; i < 14; i++) expect(r.components.weekly[i]).toBeCloseTo(three.components.weekly[i], 1)
    }
  })
})

describe('country holidays', () => {
  it('Thanksgiving gets the biggest US effect, and it is positive', () => {
    const effects = countryHolidayEffects(country('US'))
    const top = effects.reduce((a, b) => (Math.abs(b.effect) > Math.abs(a.effect) ? b : a))
    expect(top.name).toBe('Thanksgiving Day')
    expect(top.effect).toBeGreaterThan(10)
  })

  it('only the US calendar helps noticeably; the other countries barely move the validation MAE', () => {
    const none = fit(S4).metrics.mae!
    expect(country('US').metrics.mae!).toBeLessThan(none - 0.05)
    for (const c of COUNTRIES.filter((c) => c !== 'US')) {
      expect(Math.abs(country(c).metrics.mae! - none)).toBeLessThan(0.05)
      expect(country(c).metrics.mae!).toBeGreaterThan(country('US').metrics.mae!)
    }
  })

  it('the US holidays catch the Thanksgiving spike in the validation year', () => {
    const r = country('US')
    const without = fit(S4)
    const i = r.ds.indexOf('2024-11-28')
    expect(i).toBeGreaterThanOrEqual(r.nTrain)
    expect(Math.abs(r.y[i] - r.yhat[i])).toBeLessThan(Math.abs(without.y[i] - without.yhat[i]) - 5)
  })

  it('a tiny prior scale also shrinks the NFL events, so the event-days MAE gets much worse', () => {
    expect(country('US', 0.01).metrics.eventMae!).toBeGreaterThan(country('US').metrics.eventMae! + 1)
  })
})

describe('compare pair: setup 4 vs setup 4 + US holidays', () => {
  /** |error A| − |error B| on each held-out day (positive: B is closer). */
  const gains = () => {
    const a = fit(S4)
    const b = country('US')
    return a.ds.slice(a.nTrain).map((ds, k) => {
      const i = a.nTrain + k
      return { ds, gain: Math.abs(a.y[i] - a.yhat[i]) - Math.abs(b.y[i] - b.yhat[i]) }
    })
  }

  it('B has the lower MAE, yet is closer on fewer days than A', () => {
    expect(country('US').metrics.mae!).toBeLessThan(fit(S4).metrics.mae!)
    const g = gains()
    expect(g.filter((x) => x.gain > 0).length).toBeLessThan(g.filter((x) => x.gain < 0).length)
  })

  it('the gain sits on a few holidays: Thanksgiving most, then Labor Day, Christmas, MLK Day; Juneteenth gets worse', () => {
    const g = gains()
    const at = (ds: string) => g.find((x) => x.ds === ds)!.gain
    const top = [...g].sort((x, y) => y.gain - x.gain)
    expect(top[0].ds).toBe('2024-11-28') // Thanksgiving
    for (const ds of ['2024-09-02', '2024-12-25', '2024-01-15']) expect(at(ds)).toBeGreaterThan(4) // Labor Day, Christmas, MLK Day
    expect(at('2024-06-19')).toBeLessThan(-4) // Juneteenth
    const juneteenth = countryHolidayEffects(country('US')).find((e) => e.name === 'Juneteenth National Independence Day')!
    expect(juneteenth.days.filter((d) => d < country('US').day[country('US').nTrain]).length).toBe(3)
  })
})
