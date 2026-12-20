import { N_CHANGEPOINTS } from './config'
import { fromDay, loadNflTrends } from './data'
import { buildSpec, componentGroups, designMatrix } from './features'
import { fitMap } from './fit'
import { computeMetrics } from './metrics'
import { phaseOf } from './nfl/calendar'
import { linearTrend, logisticTrend } from './trend'
import type { FitResult, ProphetConfig, Series } from './types'
import { uncertaintyBand } from './uncertainty'

/** numpy.round: halves go to the nearest even number. */
function roundHalfEven(x: number): number {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

/** Prophet's changepoint placement: N_CHANGEPOINTS evenly spaced rows in the first `range` of the history. */
export function changepointRows(nTrain: number, range: number): number[] {
  const histSize = Math.floor(nTrain * range)
  const nCp = Math.min(N_CHANGEPOINTS, histSize - 1)
  if (nCp <= 0) return []
  const step = (histSize - 1) / nCp
  return Array.from({ length: nCp }, (_, i) => roundHalfEven((i + 1) * step))
}

/**
 * Fits Prophet on the training part of `series` and predicts every row: the history, then the validation
 * window (validation mode) or `periods` days beyond the data (forecast mode).
 */
export function runProphet(config: ProphetConfig, series: Series = loadNflTrends(), opts: { seed?: number; samples?: number } = {}): FitResult {
  const started = performance.now()
  const nObs = series.y.length
  const nTrain = config.validation ? nObs - config.periods : nObs
  if (nTrain < 30) throw new Error('Not enough training data.')
  const day = config.validation ? [...series.day] : [...series.day, ...Array.from({ length: config.periods }, (_, i) => series.day[nObs - 1] + i + 1)]
  const ds = day.map(fromDay)
  const y = day.map((_, i) => (i < nObs ? series.y[i] : NaN))
  const n = day.length
  const phases = day.map(phaseOf)

  // Prophet's scaling: y by its absolute maximum (floor 0), time to [0, 1] over the training history.
  let yScale = 0
  for (let i = 0; i < nTrain; i++) yScale = Math.max(yScale, Math.abs(y[i]))
  if (yScale === 0) yScale = 1
  const startDay = day[0]
  const tScaleDays = day[nTrain - 1] - startDay
  const t = Float64Array.from(day, (d) => (d - startDay) / tScaleDays)
  const cpRows = changepointRows(nTrain, config.changepointRange)
  const tChange = Float64Array.from(cpRows, (i) => t[i])

  const spec = buildSpec(config, day.slice(0, nTrain), phases.slice(0, nTrain))
  const K = spec.columns.length
  const X = designMatrix(spec, day, phases)
  const logistic = config.growth === 'logistic'
  const cap = logistic ? new Float64Array(n).fill(config.cap / yScale) : undefined

  const p = fitMap({
    growth: config.growth,
    t: t.subarray(0, nTrain),
    y: Float64Array.from({ length: nTrain }, (_, i) => y[i] / yScale),
    X: X.subarray(0, nTrain * K),
    K,
    additive: Uint8Array.from(spec.columns, (c) => (c.mode === 'additive' ? 1 : 0)),
    priorScales: Float64Array.from(spec.columns, (c) => c.priorScale),
    tChange,
    tau: config.changepointPriorScale,
    cap: cap?.subarray(0, nTrain),
  })

  const trendScaled = logistic ? logisticTrend(t, cap!, p.k, p.m, p.delta, tChange) : linearTrend(t, p.k, p.m, p.delta, tChange)
  const { groups, modes } = componentGroups(spec)
  const additiveNames = new Set(modes.additive)
  const components: Record<string, Float64Array> = {}
  for (const [name, cols] of Object.entries(groups)) {
    const out = new Float64Array(n)
    const f = additiveNames.has(name) ? yScale : 1
    for (let i = 0; i < n; i++) {
      let v = 0
      for (const j of cols) v += X[i * K + j] * p.beta[j]
      out[i] = v * f
    }
    components[name] = out
  }
  const add = components.additive_terms
  const mult = components.multiplicative_terms
  const trend = trendScaled.map((v) => v * yScale)
  const yhat = trend.map((v, i) => v * (1 + mult[i]) + add[i])
  const band = uncertaintyBand({
    growth: config.growth,
    t,
    trend: trendScaled,
    additiveTerms: add,
    multiplicativeTerms: mult,
    yhat,
    yScale,
    sigmaObs: p.sigmaObs,
    k: p.k,
    m: p.m,
    delta: p.delta,
    tChange,
    cap,
    seed: opts.seed,
    samples: opts.samples,
  })

  return {
    config,
    ds,
    day,
    y,
    nTrain,
    yhat: [...yhat],
    yhatLower: [...band.lower],
    yhatUpper: [...band.upper],
    trend: [...trend],
    trendLower: [...band.trend.lower],
    trendUpper: [...band.trend.upper],
    trendOnlyLower: [...band.trendOnly.lower],
    trendOnlyUpper: [...band.trendOnly.upper],
    components: Object.fromEntries(Object.entries(components).map(([k, v]) => [k, [...v]])),
    modes,
    changepoints: cpRows.map((row, j) => ({ ds: ds[row], t: tChange[j], delta: p.delta[j] })),
    columns: spec.columns,
    params: { k: p.k, m: p.m, sigmaObs: p.sigmaObs, delta: [...p.delta], beta: [...p.beta] },
    scaling: { yScale, startDay, tScaleDays, regressor: spec.regressor && { mu: spec.regressor.mu, std: spec.regressor.std } },
    holidayNames: spec.holidayNames,
    metrics: computeMetrics(day, y, yhat, nTrain, config.validation),
    nParams: 2 + tChange.length + K + 1,
    fit: { iterations: p.iterations, ms: performance.now() - started, converged: p.converged },
  }
}
