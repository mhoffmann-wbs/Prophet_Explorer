import { describe, expect, it } from 'vitest'
import { fitFixture, fixtureList, objectiveAtBoth, trendBandAt } from './testkit'

// The TS engine against real Prophet 1.6.0 (src/sim/__fixtures__, from scripts/export_reference.py).
// Layout must match exactly; numbers within tolerances. Don't loosen a tolerance without saying why in PLAN.md.

const meanAbs = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length

describe.each(fixtureList())('$id', (f) => {
  const r = fitFixture(f)
  const rows = f.forecast.ds.map((_, j) => j * f.forecast.stride)
  const at = (series: number[]) => rows.map((i) => series[i])

  it('builds the same model layout as Prophet', () => {
    // With no features at all Prophet adds a dummy all-zero column named "zeros"; we leave it out.
    const prophetCols = f.params.betaNames.filter((n) => n !== 'zeros')
    expect(r.columns.map((c) => c.name)).toEqual(prophetCols)
    expect(r.columns.map((c) => c.priorScale)).toEqual(f.params.priorScales.slice(0, prophetCols.length))
    expect(r.changepoints.map((c) => c.ds)).toEqual(f.changepoints)
    expect(r.scaling.yScale).toBe(f.scaling.yScale)
    expect(r.scaling.tScaleDays).toBe(f.scaling.tScaleDays)
    expect(r.nTrain).toBe(f.scaling.nTrain)
    expect([...r.holidayNames].sort()).toEqual([...f.trainHolidays].sort())
    expect(r.ds.filter((_, i) => i % f.forecast.stride === 0)).toEqual(f.forecast.ds)
    const prophetComponents = Object.keys(f.forecast).filter((k) => !['ds', 'stride', 'yhat', 'yhat_lower', 'yhat_upper', 'trend', 'trend_lower', 'trend_upper'].includes(k))
    expect(Object.keys(r.components).sort()).toEqual(prophetComponents.sort())
    for (const mode of ['additive', 'multiplicative'] as const) expect([...r.modes[mode]].sort()).toEqual(f.modes[mode])
    const reg = f.scaling.regressor.nfl_season_regressor
    if (reg) {
      expect(r.scaling.regressor!.mu).toBeCloseTo(reg[0], 12)
      expect(r.scaling.regressor!.std).toBeCloseTo(reg[1], 12)
    } else expect(r.scaling.regressor).toBeUndefined()
  })

  it('finds an optimum at least as good as Stan', () => {
    const { prophet, ours } = objectiveAtBoth(f)
    expect(ours).toBeLessThanOrEqual(prophet + 1e-6)
  })

  it('forecasts like Prophet', () => {
    expect(meanAbs(at(r.yhat), f.forecast.yhat)).toBeLessThan(0.1)
    expect(meanAbs(at(r.trend), f.forecast.trend)).toBeLessThan(0.3)
    if (f.metrics.mae !== undefined) {
      expect(Math.abs(r.metrics.mae! - f.metrics.mae)).toBeLessThan(0.1)
      expect(Math.abs(r.metrics.rmse! - f.metrics.rmse!)).toBeLessThan(0.1)
      expect(Math.abs(r.metrics.eventMae! - f.metrics.eventMae!)).toBeLessThan(0.3)
      expect(r.metrics.eventDays).toBe(f.metrics.eventDays)
    }
    expect(Math.abs(r.metrics.trainMae - f.metrics.trainMae)).toBeLessThan(0.05)
  })

  it('carries the same slope into the forecast', () => {
    // k and the individual deltas are not well identified (neighbouring changepoints share a bend, k trades
    // off against the first ones; on setup 6 our k is -1.2 points/yr, Prophet's -0.6), so the UI never shows
    // them as exact numbers. Their sum, the slope after the last changepoint, is what the forecast continues,
    // and the changepoint playground's "Slope carried into the forecast" readout relies on it matching.
    const perYear = (v: number) => (v * r.scaling.yScale * 365.25) / r.scaling.tScaleDays
    const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)
    const ours = perYear(r.params.k + sum(r.params.delta))
    const theirs = perYear(f.params.k + sum(f.params.delta))
    expect(Math.abs(ours - theirs)).toBeLessThan(0.1 + 0.1 * Math.abs(theirs))
  })

  it('has the same components', () => {
    for (const name of Object.keys(r.components)) {
      // Multiplicative components are relative factors; additive ones are in data units (0-100).
      const tol = r.modes.multiplicative.includes(name) ? 0.01 : 0.15
      expect(meanAbs(at(r.components[name]), f.forecast[name]), name).toBeLessThan(tol)
    }
  })

  it('has an uncertainty band of the same width', () => {
    const width = (lo: number[], hi: number[]) => hi.reduce((s, v, i) => s + v - lo[i], 0) / hi.length
    const split = (keep: (i: number) => boolean) => {
      const sel = rows.flatMap((i, j) => (keep(i) ? [[i, j]] : []))
      const ours = width(sel.map(([i]) => r.yhatLower[i]), sel.map(([i]) => r.yhatUpper[i]))
      const theirs = width(sel.map(([, j]) => f.forecast.yhat_lower[j]), sel.map(([, j]) => f.forecast.yhat_upper[j]))
      return ours / theirs
    }
    expect(split((i) => i < r.nTrain)).toBeCloseTo(1, 1)
    expect(Math.abs(split((i) => i >= r.nTrain) - 1)).toBeLessThan(0.03)
  })

  it('samples a trend band of the same width from the same parameters', () => {
    // Our MAP point can split the trend between k and the deltas differently from Stan's (both reach the same
    // forecast), and the band's width scales with mean |delta|. So the sampler is checked on Prophet's own
    // parameters. The band is a 10th/90th percentile of rare simulated changepoints drawn with another RNG than
    // numpy's (measured within 1.2% on every fixture), hence ±10% on the mean future width.
    const band = trendBandAt(f, r)
    const fut = rows.flatMap((i, j) => (i >= r.nTrain ? [[i, j]] : []))
    const ours = fut.reduce((s, [i]) => s + band.upper[i] - band.lower[i], 0) / fut.length
    const theirs = fut.reduce((s, [, j]) => s + f.forecast.trend_upper[j] - f.forecast.trend_lower[j], 0) / fut.length
    expect(ours / theirs).toBeGreaterThan(0.9)
    expect(ours / theirs).toBeLessThan(1.1)
  })

  it('keeps the trend band and the trend-only band on their lines in the history', () => {
    for (let i = 0; i < r.nTrain; i++) {
      expect(r.trendLower[i]).toBe(r.trendUpper[i])
      expect(r.trendOnlyLower[i]).toBe(r.yhat[i])
    }
    for (let i = r.nTrain; i < r.ds.length; i++) {
      expect(r.trendLower[i]).toBeLessThanOrEqual(r.trend[i] + 1e-9)
      expect(r.trendOnlyUpper[i] - r.trendOnlyLower[i]).toBeLessThan(r.yhatUpper[i] - r.yhatLower[i])
    }
  })
})
