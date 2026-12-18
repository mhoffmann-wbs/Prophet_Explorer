import { describe, expect, it } from 'vitest'
import { fixture, FIXTURES } from './__fixtures__'

// The scoreboard story, checked on REAL Prophet (scripts/export_reference.py). setups.test.ts (M5) asserts the
// same story on the TS engine. If real Prophet stops telling it (new data, new prophet version), rethink the setups.
const mae = (id: string) => fixture(id).metrics.mae!
const eventMae = (id: string) => fixture(id).metrics.eventMae!

describe('setup story on real Prophet (365 validation days)', () => {
  it('each basic building block lowers the validation MAE', () => {
    expect(mae('setup-2-yearly')).toBeLessThan(mae('setup-1-trend-only') - 3)
    expect(mae('setup-3-weekly')).toBeLessThan(mae('setup-2-yearly') - 0.5)
  })

  it('NFL events barely move the yearly MAE but fix the days around the events', () => {
    expect(mae('setup-4-events')).toBeLessThan(mae('setup-3-weekly'))
    expect(mae('setup-3-weekly') - mae('setup-4-events')).toBeLessThan(0.3)
    expect(eventMae('setup-4-events')).toBeLessThan(eventMae('setup-3-weekly') - 1.5)
  })

  it('the season regressor adds nothing: yearly seasonality already knows the season', () => {
    expect(Math.abs(mae('setup-5-regressor') - mae('setup-4-events'))).toBeLessThan(0.1)
  })

  it('weekly patterns that depend on the season phase are the biggest domain win', () => {
    expect(mae('setup-6-conditional-weekly')).toBeLessThan(mae('setup-4-events') - 1)
    expect(mae('setup-7-full-calendar')).toBeLessThan(mae('setup-6-conditional-weekly'))
  })

  it('multiplicative seasonality is the best setup', () => {
    const best = Object.values(FIXTURES)
      .filter((f) => f.id.startsWith('setup-'))
      .sort((a, b) => a.metrics.mae! - b.metrics.mae!)[0]
    expect(best.id).toBe('setup-8-multiplicative')
  })

  it('a very flexible trend does worse on unseen data', () => {
    expect(mae('setup-9-over-flexible')).toBeGreaterThan(mae('setup-4-events') + 0.3)
  })
})

describe('fixtures', () => {
  it('are complete and consistent', () => {
    for (const f of Object.values(FIXTURES)) {
      expect(f.params.beta).toHaveLength(f.params.betaNames.length)
      expect(f.params.delta).toHaveLength(f.changepoints.length)
      const n = f.forecast.ds.length
      for (const col of ['yhat', 'yhat_lower', 'yhat_upper', 'trend']) expect(f.forecast[col]).toHaveLength(n)
      expect(f.scaling.nTrain).toBe(5479 - (f.config.validation ? f.config.periods : 0))
    }
  })
})
