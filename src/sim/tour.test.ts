// The presenter's narration (src/content/present.ts) makes claims about each step of the walk-through. They are
// checked here on the engine's own fits, so the text cannot drift from what the app shows.
import { describe, expect, it } from 'vitest'
import { MODEL_STEPS } from '../content/present'
import { runProphet } from './prophet'
import { TOUR_STEPS } from './tour'

describe('the model walk-through', () => {
  const fits = Object.fromEntries(TOUR_STEPS.map((s) => [s.id, runProphet(s.config, undefined, { samples: 50 }).metrics]))
  const mae = (id: string) => fits[id].mae!
  const drop = (from: string, to: string) => mae(from) - mae(to)

  it('has narration for every step, in the same order', () => {
    expect(MODEL_STEPS.map((s) => s.id)).toEqual(TOUR_STEPS.map((s) => s.id))
  })

  it('changepoints hardly change the training error and make the forecast worse; the yearly curve is the biggest drop', () => {
    expect(Math.abs(fits['stiff-trend'].trainMae - fits.trend.trainMae)).toBeLessThan(0.1)
    expect(mae('trend')).toBeGreaterThan(mae('stiff-trend'))
    const drops = TOUR_STEPS.slice(1).map((s, k) => drop(TOUR_STEPS[k].id, s.id))
    expect(Math.max(...drops)).toBe(drop('trend', 'yearly'))
  })

  it('events fix their own days, the regressor is redundant', () => {
    expect(fits.events.eventMae!).toBeLessThan(fits.weekly.eventMae! - 1)
    expect(Math.abs(drop('weekly', 'events'))).toBeLessThan(0.3)
    expect(Math.abs(drop('events', 'regressor'))).toBeLessThan(0.05)
  })

  it('the conditional weekly pattern is the biggest win after the yearly curve, multiplicative is the best', () => {
    const drops = TOUR_STEPS.slice(1).map((s, k) => ({ id: s.id, d: drop(TOUR_STEPS[k].id, s.id) })).sort((a, b) => b.d - a.d)
    expect(drops.slice(0, 2).map((x) => x.id)).toEqual(['yearly', 'conditional'])
    expect(Math.min(...TOUR_STEPS.map((s) => mae(s.id)))).toBe(mae('multiplicative'))
  })
})
