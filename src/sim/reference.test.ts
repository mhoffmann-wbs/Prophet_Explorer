import { describe, expect, it } from 'vitest'
import { fixture, FIXTURES } from './__fixtures__'
import { assertSetupStory } from './testkit'

// The scoreboard story, checked on REAL Prophet (scripts/export_reference.py). setups.test.ts asserts the same story
// on the TS engine. If real Prophet stops telling it (new data, new prophet version), rethink the setups.
assertSetupStory('real Prophet', (id) => {
  const m = fixture(id).metrics
  return { mae: m.mae!, eventMae: m.eventMae! }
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
