import { INTERVAL_WIDTH, UNCERTAINTY_SAMPLES } from './config'
import { laplace, normal, percentileSorted, rng } from './rng'
import type { Growth } from './types'

// Prophet's uncertainty interval (forecaster.py, predict(vectorized=True)) for a MAP fit:
// - in the history (t <= 1) the trend is fixed, so the interval is just observation noise. We compute that
//   part exactly (yhat ± z·sigma) instead of sampling it;
// - in the future every day may bring a new changepoint with probability S·Δt (S = number of changepoints),
//   with a Laplace(mean |delta|) change of the growth rate. Each sample integrates those changes into a trend
//   path, then adds noise; the interval is the 10th/90th percentile of the samples.

export interface UncertaintyInput {
  growth: Growth
  /** Scaled time of all rows (sorted). */
  t: Float64Array
  /** Expected trend (scaled) of all rows. */
  trend: Float64Array
  /** Data units: additive terms (already × yScale) and the multiplicative factor terms. */
  additiveTerms: Float64Array
  multiplicativeTerms: Float64Array
  yhat: Float64Array
  yScale: number
  sigmaObs: number
  k: number
  m: number
  delta: Float64Array
  tChange: Float64Array
  /** Logistic only: cap / yScale per row. */
  cap?: Float64Array
  samples?: number
  seed?: number
}

/** Two-sided normal quantile for INTERVAL_WIDTH = 0.8. */
const Z_80 = 1.2815515655446004

export interface Band {
  lower: Float64Array
  upper: Float64Array
}

export interface UncertaintyBands extends Band {
  /** Prophet's trend_lower / trend_upper: the interval of the sampled trends alone (data units). */
  trend: Band
  /** The interval yhat would have with trend uncertainty only, i.e. without observation noise. */
  trendOnly: Band
}

export function uncertaintyBand(inp: UncertaintyInput): UncertaintyBands {
  const { t, trend, additiveTerms, multiplicativeTerms, yhat, yScale, sigmaObs } = inp
  const n = t.length
  const lower = new Float64Array(n)
  const upper = new Float64Array(n)
  // In the history the trend is fixed: both trend bands collapse onto their lines.
  const trendBand = { lower: trend.map((v) => v * yScale), upper: trend.map((v) => v * yScale) }
  const trendOnly = { lower: Float64Array.from(yhat), upper: Float64Array.from(yhat) }
  const noise = sigmaObs * yScale
  let first = n
  for (let i = 0; i < n; i++) {
    if (t[i] > 1 && first === n) first = i
    lower[i] = yhat[i] - Z_80 * noise
    upper[i] = yhat[i] + Z_80 * noise
  }
  const nF = n - first
  if (nF === 0) return { lower, upper, trend: trendBand, trendOnly }

  const samples = inp.samples ?? UNCERTAINTY_SAMPLES
  const rand = rng(inp.seed ?? 42)
  const S = inp.tChange.length
  let singleDiff = 0
  if (nF > 1) singleDiff = (t[n - 1] - t[first]) / (nF - 1)
  else singleDiff = t[first] - t[first - 1]
  const likelihood = S * singleDiff
  let meanDelta = 1e-8
  for (const d of inp.delta) meanDelta += Math.abs(d) / Math.max(1, inp.delta.length)

  // Smoothed slope-change matrix row (Prophet's _make_trend_shift_matrix).
  const shift = new Float64Array(nF)
  const mat = new Float64Array(nF)
  const drawShifts = () => {
    for (let i = 0; i < nF; i++) {
      const change = rand() < likelihood
      const value = laplace(rand, meanDelta)
      shift[i] = change ? value : 0
    }
    for (let i = 0; i < nF; i++) mat[i] = ((i > 0 ? shift[i - 1] : 0) + shift[i]) / 2
  }

  // trendDev[s * nF + i]: deviation of sample s from the expected trend (scaled units).
  const trendDev = new Float64Array(samples * nF)
  if (inp.growth === 'linear') {
    for (let s = 0; s < samples; s++) {
      drawShifts()
      let slope = 0
      let level = 0
      for (let i = 0; i < nF; i++) {
        slope += mat[i]
        level += slope
        trendDev[s * nF + i] = level * singleDiff
      }
    }
  } else {
    logisticDeviation(inp, first, nF, singleDiff, samples, drawShifts, mat, trendDev)
  }

  const ys = new Float64Array(samples)
  const trs = new Float64Array(samples)
  const ysTrend = new Float64Array(samples)
  const lowerP = (100 * (1 - INTERVAL_WIDTH)) / 2
  const upperP = (100 * (1 + INTERVAL_WIDTH)) / 2
  // Noise per (sample, row), drawn in a fixed order so results don't depend on loop layout.
  const noiseDraws = new Float64Array(samples * nF)
  for (let q = 0; q < noiseDraws.length; q++) noiseDraws[q] = normal(rand) * noise
  for (let i = 0; i < nF; i++) {
    const r = first + i
    for (let s = 0; s < samples; s++) {
      const tr = (trend[r] + trendDev[s * nF + i]) * yScale
      trs[s] = tr
      ysTrend[s] = tr * (1 + multiplicativeTerms[r]) + additiveTerms[r]
      ys[s] = ysTrend[s] + noiseDraws[s * nF + i]
    }
    ys.sort()
    trs.sort()
    ysTrend.sort()
    lower[r] = percentileSorted(ys, lowerP)
    upper[r] = percentileSorted(ys, upperP)
    trendBand.lower[r] = percentileSorted(trs, lowerP)
    trendBand.upper[r] = percentileSorted(trs, upperP)
    trendOnly.lower[r] = percentileSorted(ysTrend, lowerP)
    trendOnly.upper[r] = percentileSorted(ysTrend, upperP)
  }
  return { lower, upper, trend: trendBand, trendOnly }
}

/** Prophet's _logistic_uncertainty: replays the fitted changepoints on a daily grid, then the sampled future ones. */
function logisticDeviation(
  inp: UncertaintyInput,
  first: number,
  nF: number,
  singleDiff: number,
  samples: number,
  drawShifts: () => void,
  mat: Float64Array,
  out: Float64Array,
) {
  const { t, k, m, delta, tChange, cap } = inp
  // History on a grid 0, Δt, 2Δt, … ≤ 1 + Δt; each fitted delta sits on the first grid point after its changepoint.
  const nGrid = Math.ceil((1 + singleDiff) / singleDiff - 1e-9)
  const hist = new Float64Array(nGrid)
  for (const [j, cp] of tChange.entries()) {
    // Changepoints sit on training days, i.e. exactly on the grid: the next grid point is one further.
    const idx = Math.min(nGrid - 1, Math.round(cp / singleDiff) + 1)
    hist[idx] = delta[j]
  }
  let kHist = k
  let gammaSum = 0
  for (let i = 0; i < nGrid; i++) {
    if (hist[i] === 0) continue
    const kNext = kHist + hist[i]
    gammaSum += (i * singleDiff - m - gammaSum) * (1 - kHist / kNext)
    kHist = kNext
  }
  const mean = new Float64Array(nF)
  for (let s = 0; s < samples; s++) {
    drawShifts()
    let kt = kHist
    let gs = gammaSum
    for (let i = 0; i < nF; i++) {
      const r = first + i
      if (mat[i] !== 0) {
        const kNext = kt + mat[i]
        gs += (t[r] - m - gs) * (1 - kt / kNext)
        kt = kNext
      }
      const v = cap![r] / (1 + Math.exp(-kt * (t[r] - (m + gs))))
      out[s * nF + i] = v
      mean[i] += v / samples
    }
  }
  // Prophet centres the sampled trends on their mean: only the spread is used.
  for (let s = 0; s < samples; s++) for (let i = 0; i < nF; i++) out[s * nF + i] -= mean[i]
}
