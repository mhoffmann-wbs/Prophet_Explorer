import { linearTrend, logisticGamma, logisticTrend } from './trend'
import type { Growth } from './types'

// MAP fit of Prophet's Stan model (prophet.stan), on scaled data:
//   k, m ~ Normal(0, 5)          delta ~ Laplace(0, tau)        sigma ~ HalfNormal(0.5)
//   beta_j ~ Normal(0, s_j)      y ~ Normal(trend * (1 + X_m beta) + X_a beta, sigma)
// Prophet finds the same optimum with Stan's L-BFGS. The problem is small (≤ ~120 parameters) but badly
// conditioned, so we use damped Gauss-Newton instead, which needs 10-100 iterations rather than thousands:
// - |delta| is smoothed as sqrt(delta^2 + L1_EPS^2) (Stan's L-BFGS doesn't reach exact zeros either) and handled
//   by majorize-minimize: each step replaces it with the quadratic that touches it at the current delta;
// - sigma is profiled out: for a given residual sum of squares its optimum has a closed form;
// - each step solves (J^T J / sigma^2 + prior curvature) d = -gradient, then backtracks until the true objective
//   decreases. With linear growth and additive terms the model is linear in the parameters, so J^T J is built once.

export const L1_EPS = 1e-6

export interface FitInput {
  growth: Growth
  /** Scaled time, sorted ascending (0 = first training day, 1 = last). */
  t: Float64Array
  /** y / yScale. */
  y: Float64Array
  /** Row-major design matrix, t.length × K. */
  X: Float64Array
  K: number
  /** Per column: 1 = additive, 0 = multiplicative. */
  additive: Uint8Array
  priorScales: Float64Array
  tChange: Float64Array
  /** Changepoint prior scale. */
  tau: number
  /** Logistic only: cap / yScale per row. */
  cap?: Float64Array
}

export interface FitParams {
  k: number
  m: number
  delta: Float64Array
  beta: Float64Array
  sigmaObs: number
  iterations: number
  converged: boolean
}

/** Prophet's starting values (linear_growth_init / logistic_growth_init). */
export function initialTrend(inp: FitInput): { k: number; m: number } {
  const { t, y } = inp
  const n = t.length
  const T = t[n - 1] - t[0]
  if (inp.growth === 'linear') {
    const k = (y[n - 1] - y[0]) / T
    return { k, m: y[0] - k * t[0] }
  }
  const C0 = inp.cap![0]
  const C1 = inp.cap![n - 1]
  const y0 = Math.max(0.01 * C0, Math.min(0.99 * C0, y[0]))
  const y1 = Math.max(0.01 * C1, Math.min(0.99 * C1, y[n - 1]))
  let r0 = C0 / y0
  const r1 = C1 / y1
  if (Math.abs(r0 - r1) <= 0.01) r0 *= 1.05
  const L0 = Math.log(r0 - 1)
  const L1 = Math.log(r1 - 1)
  return { k: (L0 - L1) / T, m: (L0 * T) / (L0 - L1) }
}

/**
 * Negative log posterior (constants dropped, like Stan) over theta = [k, m, delta (S), beta (K), log sigma],
 * with its analytic gradient. `state` keeps the last evaluation's trend, multiplicative factor and RSS.
 */
export function makeObjective(inp: FitInput) {
  const { t, y, X, K, additive, priorScales, tChange, tau, growth, cap } = inp
  const n = t.length
  const S = tChange.length
  const P = 2 + S + K + 1
  const iB = 2 + S
  const iSigma = P - 1

  // First row at or after each changepoint (t is sorted).
  const cpRow = new Int32Array(S)
  for (let j = 0, i = 0; j < S; j++) {
    while (i < n && t[i] < tChange[j]) i++
    cpRow[j] = i
  }

  const vm = new Float64Array(n)
  const gTrend = new Float64Array(n)
  // Logistic only: per-row growth rate and offset, and gradient buffers.
  const rRow = new Float64Array(n)
  const oRow = new Float64Array(n)
  const lTrend = new Float64Array(n)
  const gRate = new Float64Array(S)
  const gOff = new Float64Array(S)
  const ks = new Float64Array(S + 1)
  const ksBar = new Float64Array(S + 1)
  const A = new Float64Array(S)
  const B = new Float64Array(S)
  const state = { trend: lTrend as Float64Array, vm, rss: 0 }

  const logisticForward = (k: number, m: number, delta: ArrayLike<number>) => {
    const gamma = logisticGamma(k, m, delta, tChange)
    let rate = k
    let offset = m
    let j = 0
    for (let i = 0; i < n; i++) {
      while (j < S && t[i] >= tChange[j]) {
        rate += delta[j]
        offset += gamma[j]
        j++
      }
      rRow[i] = rate
      oRow[i] = offset
      lTrend[i] = cap![i] / (1 + Math.exp(-rate * (t[i] - offset)))
    }
    return gamma
  }

  const objective = (theta: Float64Array, grad: Float64Array): number => {
    const k = theta[0]
    const m = theta[1]
    const delta = theta.subarray(2, iB)
    const beta = theta.subarray(iB, iB + K)
    const logSigma = theta[iSigma]
    const s2 = Math.exp(2 * logSigma)
    const gamma = growth === 'logistic' ? logisticForward(k, m, delta) : undefined
    const trend = gamma ? lTrend : linearTrend(t, k, m, delta, tChange)
    state.trend = trend
    grad.fill(0)

    let rss = 0
    for (let i = 0; i < n; i++) {
      let a = 0
      let mu = 0
      const row = i * K
      for (let j = 0; j < K; j++) {
        const x = X[row + j]
        if (x !== 0) {
          if (additive[j]) a += x * beta[j]
          else mu += x * beta[j]
        }
      }
      vm[i] = mu
      const e = y[i] - (trend[i] * (1 + mu) + a)
      rss += e * e
      const gMu = -e / s2
      gTrend[i] = gMu * (1 + mu)
      const gMult = gMu * trend[i]
      for (let j = 0; j < K; j++) {
        const x = X[row + j]
        if (x !== 0) grad[iB + j] += x * (additive[j] ? gMu : gMult)
      }
    }
    state.rss = rss

    let f = rss / (2 * s2) + n * logSigma + s2 / (2 * 0.25) + (k * k + m * m) / (2 * 25)
    grad[iSigma] = -rss / s2 + n + s2 / 0.25
    grad[0] += k / 25
    grad[1] += m / 25
    for (let j = 0; j < K; j++) {
      const ps2 = priorScales[j] * priorScales[j]
      f += (beta[j] * beta[j]) / (2 * ps2)
      grad[iB + j] += beta[j] / ps2
    }
    for (let j = 0; j < S; j++) {
      const r = Math.sqrt(delta[j] * delta[j] + L1_EPS * L1_EPS)
      f += r / tau
      grad[2 + j] += delta[j] / (r * tau)
    }

    if (!gamma) {
      // d trend_i / d delta_j = (t_i - tChange_j) for rows at or after the changepoint: suffix sums.
      let sum = 0
      let sumT = 0
      let j = S - 1
      for (let i = n - 1; i >= 0; i--) {
        sum += gTrend[i]
        sumT += gTrend[i] * t[i]
        while (j >= 0 && cpRow[j] === i) {
          grad[2 + j] += sumT - tChange[j] * sum
          j--
        }
      }
      grad[0] += sumT
      grad[1] += sum
    } else {
      // trend_i = cap / (1 + exp(-r_i (t_i - o_i))) with r_i = k + active deltas, o_i = m + active gammas.
      // Gradients w.r.t. r and o are summed per changepoint (suffix sums), then backpropagated through the
      // gamma recursion: gamma_j = (tChange_j - m - sum_{l<j} gamma_l) * (1 - ks_j / ks_{j+1}).
      let sumR = 0
      let sumO = 0
      let j = S - 1
      gRate.fill(0)
      gOff.fill(0)
      for (let i = n - 1; i >= 0; i--) {
        const c = gTrend[i] * trend[i] * (1 - trend[i] / cap![i])
        sumR += c * (t[i] - oRow[i])
        sumO -= c * rRow[i]
        while (j >= 0 && cpRow[j] === i) {
          gRate[j] = sumR
          gOff[j] = sumO
          j--
        }
      }
      let kBar = sumR
      let mBar = sumO
      for (let q = 0; q < S; q++) grad[2 + q] += gRate[q]
      ks[0] = k
      for (let q = 0; q < S; q++) ks[q + 1] = ks[q] + delta[q]
      let gammaPrefix = 0
      for (let q = 0; q < S; q++) {
        A[q] = tChange[q] - m - gammaPrefix
        B[q] = 1 - ks[q] / ks[q + 1]
        gammaPrefix += gamma[q]
      }
      ksBar.fill(0)
      let later = 0 // sum over l > q of gammaBar_l * B_l
      for (let q = S - 1; q >= 0; q--) {
        const gBar = gOff[q] - later
        later += gBar * B[q]
        mBar -= gBar * B[q]
        ksBar[q] -= (gBar * A[q]) / ks[q + 1]
        ksBar[q + 1] += (gBar * A[q] * ks[q]) / (ks[q + 1] * ks[q + 1])
      }
      // ks_q = k + sum_{l<q} delta_l
      let suffix = 0
      for (let q = S; q >= 0; q--) {
        kBar += ksBar[q]
        if (q < S) grad[2 + q] += suffix
        suffix += ksBar[q]
      }
      grad[0] += kBar
      grad[1] += mBar
    }
    return f
  }
  return { objective, state, cpRow, P, iB, iSigma }
}

/** Optimal log(sigma) for a residual sum of squares: root of -RSS/s^2 + n + 4 s^2 = 0 (s = sigma). */
const profiledLogSigma = (rss: number, n: number) => 0.5 * Math.log((-n + Math.sqrt(n * n + 16 * rss)) / 8)

const MAX_ITERATIONS = 300
/** Stop after two steps that each lower the objective by less than this (relative). */
const REL_TOL = 1e-8
/** Multiplicative terms: rebuild J^T J every this many iterations (the gradient stays exact). Logistic growth
 * rebuilds every iteration: its Jacobian changes too much from step to step. */
const REFRESH_EVERY = 4

export function fitMap(inp: FitInput): FitParams {
  const { t, X, K, additive, tChange, tau, growth } = inp
  const n = t.length
  const S = tChange.length
  const { objective, state, cpRow, P, iB, iSigma } = makeObjective(inp)
  const Q = P - 1
  const linearModel = growth === 'linear' && additive.every((a) => a === 1)

  // Evaluates the objective with sigma at its optimum for theta's residuals (two passes: RSS, then f and grad).
  const grad = new Float64Array(P)
  const evaluate = (theta: Float64Array) => {
    objective(theta, grad)
    theta[iSigma] = profiledLogSigma(state.rss, n)
    return objective(theta, grad)
  }

  // Prophet's starting point: trend init, deltas and betas 0.
  const { k: k0, m: m0 } = initialTrend(inp)
  let theta = new Float64Array(P)
  theta[0] = k0
  theta[1] = m0
  let f = evaluate(theta)

  const H = new Float64Array(Q * Q)
  const HLik = new Float64Array(Q * Q)
  let hLikReady = false
  const idx = new Int32Array(Q)
  const val = new Float64Array(Q)
  const trendJ = new Float64Array(2 + S)
  const d = new Float64Array(P)
  const g = new Float64Array(P)
  let converged = false
  let iterations = 0
  let small = 0
  let lastRefresh = 0

  for (iterations = 1; iterations <= MAX_ITERATIONS; iterations++) {
    g.set(grad)
    const s2 = Math.exp(2 * theta[iSigma])
    const trend = Float64Array.from(state.trend)
    const vm = Float64Array.from(state.vm)

    // Gauss-Newton curvature of the likelihood: J^T J, J = d mu / d theta (sparse rows).
    if (!hLikReady && (linearModel || iterations - lastRefresh >= (growth === 'logistic' ? 1 : REFRESH_EVERY) || iterations === 1)) {
      HLik.fill(0)
      const jac = growth === 'logistic' ? logisticTrendJacobian(inp, theta) : undefined
      for (let i = 0; i < n; i++) {
        let nnz = 0
        const f1 = 1 + vm[i]
        if (jac) {
          for (let q = 0; q < 2 + S; q++) trendJ[q] = jac[i * (2 + S) + q]
        } else {
          trendJ.fill(0)
          trendJ[0] = t[i]
          trendJ[1] = 1
          for (let j = 0; j < S && cpRow[j] <= i; j++) trendJ[2 + j] = t[i] - tChange[j]
        }
        for (let q = 0; q < 2 + S; q++) {
          if (trendJ[q] !== 0) {
            idx[nnz] = q
            val[nnz++] = trendJ[q] * f1
          }
        }
        for (let j = 0; j < K; j++) {
          const x = X[i * K + j]
          if (x !== 0) {
            idx[nnz] = iB + j
            val[nnz++] = additive[j] ? x : x * trend[i]
          }
        }
        for (let a = 0; a < nnz; a++) {
          const ra = idx[a] * Q
          const v = val[a]
          for (let b = 0; b <= a; b++) HLik[ra + idx[b]] += v * val[b]
        }
      }
      hLikReady = linearModel
      lastRefresh = iterations
    }

    // Full curvature: likelihood / sigma^2 + priors + the majorizer of the smoothed |delta|.
    for (let a = 0; a < Q; a++) for (let b = 0; b <= a; b++) H[a * Q + b] = HLik[a * Q + b] / s2
    H[0] += 1 / 25
    H[Q + 1] += 1 / 25
    for (let j = 0; j < S; j++) H[(2 + j) * Q + 2 + j] += 1 / (tau * Math.sqrt(theta[2 + j] ** 2 + L1_EPS * L1_EPS))
    for (let j = 0; j < K; j++) H[(iB + j) * Q + iB + j] += 1 / inp.priorScales[j] ** 2
    const L = cholesky(H, Q)
    solveCholesky(L, Q, g, d)
    let slope = 0
    for (let q = 0; q < Q; q++) {
      d[q] = -d[q]
      slope += d[q] * g[q]
    }
    d[iSigma] = 0

    // Backtracking line search on the true objective.
    let step = 1
    let next = theta
    let fNext = f
    for (let ls = 0; ls < 40; ls++) {
      const cand = new Float64Array(P)
      for (let q = 0; q < P; q++) cand[q] = theta[q] + step * d[q]
      const fc = evaluate(cand)
      if (Number.isFinite(fc) && fc <= f + 1e-4 * step * slope) {
        next = cand
        fNext = fc
        break
      }
      step /= 2
    }
    if (next === theta) {
      evaluate(theta) // restore state/grad for theta
      converged = true // no further decrease possible
      break
    }
    const rel = (f - fNext) / Math.max(1, Math.abs(f))
    theta = next
    f = fNext
    small = rel < REL_TOL ? small + 1 : 0
    if (small >= 2) {
      converged = true
      break
    }
  }

  return {
    k: theta[0],
    m: theta[1],
    delta: theta.slice(2, iB),
    beta: theta.slice(iB, iB + K),
    sigmaObs: Math.exp(theta[iSigma]),
    iterations: Math.min(iterations, MAX_ITERATIONS),
    converged,
  }
}

/** d trend / d [k, m, delta] for logistic growth, by central differences (row-major, n × (2 + S)). */
function logisticTrendJacobian(inp: FitInput, theta: Float64Array): Float64Array {
  const { t, tChange, cap } = inp
  const n = t.length
  const w = 2 + tChange.length
  const J = new Float64Array(n * w)
  const p = Float64Array.from(theta.subarray(0, w))
  for (let q = 0; q < w; q++) {
    const h = 1e-6 * Math.max(1, Math.abs(p[q]))
    const orig = p[q]
    p[q] = orig + h
    const up = logisticTrend(t, cap!, p[0], p[1], p.subarray(2), tChange)
    p[q] = orig - h
    const down = logisticTrend(t, cap!, p[0], p[1], p.subarray(2), tChange)
    p[q] = orig
    for (let i = 0; i < n; i++) J[i * w + q] = (up[i] - down[i]) / (2 * h)
  }
  return J
}

/** Lower-triangular Cholesky factor of a symmetric positive-definite matrix (only the lower triangle is read). */
function cholesky(A: Float64Array, n: number): Float64Array {
  const L = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i * n + j]
      for (let k = 0; k < j; k++) sum -= L[i * n + k] * L[j * n + k]
      if (i === j) L[i * n + i] = Math.sqrt(Math.max(sum, 1e-300))
      else L[i * n + j] = sum / L[j * n + j]
    }
  }
  return L
}

/** Solves (L L^T) x = b for the first n entries. */
function solveCholesky(L: Float64Array, n: number, b: Float64Array, x: Float64Array) {
  for (let i = 0; i < n; i++) {
    let v = b[i]
    for (let k = 0; k < i; k++) v -= L[i * n + k] * x[k]
    x[i] = v / L[i * n + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    let v = x[i]
    for (let k = i + 1; k < n; k++) v -= L[k * n + i] * x[k]
    x[i] = v / L[i * n + i]
  }
}
