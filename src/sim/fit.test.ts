import { describe, expect, it } from 'vitest'
import { fixture } from './__fixtures__'
import { makeObjective } from './fit'
import { runProphet } from './prophet'
import { DEFAULT_CONFIG } from './config'
import { fitInputFor } from './testkit'

describe('objective gradient', () => {
  // Analytic gradient vs central differences, at a point away from the optimum, for each model kind.
  it.each(['setup-7-full-calendar', 'setup-8-multiplicative', 'edge-logistic'])('%s', (id) => {
    const inp = fitInputFor(fixture(id))
    const { objective, P } = makeObjective(inp)
    const theta = new Float64Array(P)
    for (let q = 0; q < P; q++) theta[q] = 0.01 * Math.sin(q + 1)
    theta[0] = inp.growth === 'logistic' ? 1 : 0.05
    theta[1] = inp.growth === 'logistic' ? 2.5 : 0.1
    theta[P - 1] = Math.log(0.1)
    const grad = new Float64Array(P)
    objective(theta, grad)
    const scratch = new Float64Array(P)
    for (let q = 0; q < P; q++) {
      const h = 1e-6
      const up = Float64Array.from(theta)
      const down = Float64Array.from(theta)
      up[q] += h
      down[q] -= h
      const numeric = (objective(up, scratch) - objective(down, scratch)) / (2 * h)
      expect(Math.abs(grad[q] - numeric) / Math.max(1, Math.abs(numeric)), `param ${q}`).toBeLessThan(1e-4)
    }
  })
})

describe('runProphet', () => {
  it('is deterministic, band included', () => {
    const a = runProphet({ ...DEFAULT_CONFIG, validation: false, periods: 200 })
    const b = runProphet({ ...DEFAULT_CONFIG, validation: false, periods: 200 })
    expect(a.yhatUpper).toEqual(b.yhatUpper)
    expect(a.yhat).toEqual(b.yhat)
  })

  it('converges quickly', () => {
    const r = runProphet(fixture('setup-7-full-calendar').config as never)
    expect(r.fit.converged).toBe(true)
    expect(r.fit.iterations).toBeLessThan(300)
  })

  it('forecasts beyond the data in forecast mode', () => {
    const r = runProphet({ ...DEFAULT_CONFIG, validation: false, periods: 730 })
    expect(r.ds.at(-1)).toBe('2026-12-31')
    expect(Number.isNaN(r.y.at(-1))).toBe(true)
    expect(r.metrics.mae).toBeUndefined()
  })

  it('widens the band only slightly into the future, like Prophet on this data', () => {
    // Future trend changes are drawn with the fitted deltas' mean size, but on this series the observation noise
    // dominates the band: real Prophet's band is 1.5% wider after 730 days, with flexibility 0.05 and 0.5 alike.
    const width = (r: ReturnType<typeof runProphet>) => (r.yhatUpper.at(-1)! - r.yhatLower.at(-1)!) / (r.yhatUpper[0] - r.yhatLower[0])
    const stiff = width(runProphet({ ...DEFAULT_CONFIG, validation: false, periods: 730 }))
    const flexible = width(runProphet({ ...DEFAULT_CONFIG, validation: false, periods: 730, changepointPriorScale: 0.5 }))
    for (const w of [stiff, flexible]) {
      expect(w).toBeGreaterThan(1)
      expect(w).toBeLessThan(1.05)
    }
  })
})
