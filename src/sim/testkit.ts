// Shared helpers for engine tests: fits are cached, so each fixture config is fitted once per test run.
import { describe, expect, it } from 'vitest'
import { FIXTURES, type Fixture } from './__fixtures__'
import { loadNflTrends } from './data'
import { buildSpec, designMatrix } from './features'
import { makeObjective, type FitInput } from './fit'
import { phaseOf } from './nfl/calendar'
import { changepointRows, runProphet } from './prophet'
import { SETUPS } from './setups'
import { linearTrend, logisticTrend } from './trend'
import type { FitResult, ProphetConfig } from './types'
import { uncertaintyBand } from './uncertainty'

const SETUP_IDS = SETUPS.map((s) => s.id)

const cache = new Map<string, FitResult>()

export function fitFixture(f: Fixture): FitResult {
  let r = cache.get(f.id)
  if (!r) cache.set(f.id, (r = runProphet(f.config as unknown as ProphetConfig)))
  return r
}

export const fixtureList = () => Object.values(FIXTURES).sort((a, b) => a.id.localeCompare(b.id))

/** The fit input runProphet would build for a fixture's training data. */
export function fitInputFor(f: Fixture): FitInput {
  const c = f.config as unknown as ProphetConfig
  const s = loadNflTrends()
  const nTrain = f.scaling.nTrain
  const day = s.day.slice(0, nTrain)
  const phases = day.map(phaseOf)
  const spec = buildSpec(c, day, phases)
  const yScale = f.scaling.yScale
  const t = Float64Array.from(day, (d) => (d - day[0]) / (day[nTrain - 1] - day[0]))
  return {
    growth: c.growth,
    t,
    y: Float64Array.from(s.y.slice(0, nTrain), (v) => v / yScale),
    X: designMatrix(spec, day, phases),
    K: spec.columns.length,
    additive: Uint8Array.from(spec.columns, (col) => (col.mode === 'additive' ? 1 : 0)),
    priorScales: Float64Array.from(spec.columns, (col) => col.priorScale),
    tChange: Float64Array.from(changepointRows(nTrain, c.changepointRange), (i) => t[i]),
    tau: c.changepointPriorScale,
    cap: c.growth === 'logistic' ? new Float64Array(nTrain).fill(c.cap / yScale) : undefined,
  }
}

/** Prophet's trend band recomputed by our sampler from Prophet's own fitted parameters, on the rows of `r`. */
export function trendBandAt(f: Fixture, r: FitResult): { lower: Float64Array; upper: Float64Array } {
  const c = f.config as unknown as ProphetConfig
  const { k, m, delta, sigmaObs } = f.params
  const t = Float64Array.from(r.day, (d) => (d - r.scaling.startDay) / r.scaling.tScaleDays)
  const tChange = Float64Array.from(r.changepoints, (cp) => cp.t)
  const cap = c.growth === 'logistic' ? new Float64Array(t.length).fill(c.cap / r.scaling.yScale) : undefined
  const trend = cap ? logisticTrend(t, cap, k, m, delta, tChange) : linearTrend(t, k, m, delta, tChange)
  const zeros = new Float64Array(t.length)
  const yhat = trend.map((v) => v * r.scaling.yScale)
  return uncertaintyBand({ growth: c.growth, t, trend, additiveTerms: zeros, multiplicativeTerms: zeros, yhat, yScale: r.scaling.yScale, sigmaObs, k, m, delta: Float64Array.from(delta), tChange, cap }).trend
}

/** The objective at Prophet's own fitted parameters and at ours. */
export function objectiveAtBoth(f: Fixture): { prophet: number; ours: number } {
  const inp = fitInputFor(f)
  const { objective, P } = makeObjective(inp)
  const g = new Float64Array(P)
  const theirs = [f.params.k, f.params.m, ...f.params.delta, ...(inp.K ? f.params.beta : []), Math.log(f.params.sigmaObs)]
  const r = fitFixture(f)
  const ours = [r.params.k, r.params.m, ...r.params.delta, ...r.params.beta, Math.log(r.params.sigmaObs)]
  return { prophet: objective(Float64Array.from(theirs), g), ours: objective(Float64Array.from(ours), g) }
}

/** Validation metrics per setup id: real Prophet's (reference.test.ts) or the TS engine's (setups.test.ts). */
export type SetupScores = (id: string) => { mae: number; eventMae: number }

/** The scoreboard story of PLAN.md ("Setups"). Both test files assert the same claims, on different numbers. */
export function assertSetupStory(label: string, scores: SetupScores) {
  const mae = (id: string) => scores(id).mae
  const eventMae = (id: string) => scores(id).eventMae

  describe(`setup story on ${label} (365 validation days)`, () => {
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
      const best = SETUP_IDS.reduce((a, b) => (mae(b) < mae(a) ? b : a))
      expect(best).toBe('setup-8-multiplicative')
    })

    it('a very flexible trend does worse on unseen data', () => {
      expect(mae('setup-9-over-flexible')).toBeGreaterThan(mae('setup-4-events') + 0.3)
    })
  })
}
