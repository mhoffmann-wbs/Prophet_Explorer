import { describe, expect, it } from 'vitest'
import { fixture } from './__fixtures__'
import { DEFAULT_CONFIG } from './config'
import { changedPaths, matchSetup, SETUPS, setupById } from './setups'
import { assertSetupStory, fitFixture } from './testkit'

describe('setups', () => {
  it('have the same configs as their real-Prophet fixtures', () => {
    for (const s of SETUPS) expect(changedPaths(fixture(s.id).config as never, s.config), s.id).toEqual([])
  })

  it('are numbered in scoreboard order and build on earlier setups', () => {
    SETUPS.forEach((s, i) => expect(s.n).toBe(i + 1))
    for (const s of SETUPS) if (s.builds) expect(setupById(s.builds)!.n).toBeLessThan(s.n)
  })

  it('list what changed against the setup they build on', () => {
    const changes = (id: string) => {
      const s = setupById(id)!
      return changedPaths(setupById(s.builds!)!.config, s.config)
    }
    expect(changes('setup-4-events')).toEqual(['superBowl.on', 'draft.on'])
    expect(changes('setup-9-over-flexible')).toEqual(['changepointPriorScale', 'changepointRange'])
  })

  it('are recognised from a config', () => {
    expect(matchSetup(structuredClone(SETUPS[6].config))?.id).toBe('setup-7-full-calendar')
    expect(matchSetup(DEFAULT_CONFIG)?.id).toBe('setup-2-yearly')
    expect(matchSetup({ ...DEFAULT_CONFIG, periods: 180 })).toBeUndefined()
  })
})

// The same story as reference.test.ts, now on the TS engine's own fits.
assertSetupStory('the TS engine', (id) => {
  const m = fitFixture(fixture(id)).metrics
  return { mae: m.mae!, eventMae: m.eventMae! }
})
