// Prophet's piecewise trends (prophet.stan / forecaster.py). `t` must be sorted ascending; changepoints too.

/** Piecewise-linear trend: the growth rate changes by delta[j] at tChange[j], and the line stays continuous. */
export function linearTrend(t: ArrayLike<number>, k: number, m: number, delta: ArrayLike<number>, tChange: ArrayLike<number>): Float64Array {
  const out = new Float64Array(t.length)
  let rate = k
  let offset = m
  let j = 0
  for (let i = 0; i < t.length; i++) {
    while (j < tChange.length && t[i] >= tChange[j]) {
      rate += delta[j]
      offset -= delta[j] * tChange[j]
      j++
    }
    out[i] = rate * t[i] + offset
  }
  return out
}

/** Offset adjustments that keep the logistic trend continuous at each changepoint (Stan's logistic_gamma). */
export function logisticGamma(k: number, m: number, delta: ArrayLike<number>, tChange: ArrayLike<number>): Float64Array {
  const gamma = new Float64Array(tChange.length)
  let kPrev = k
  let mPrev = m
  for (let j = 0; j < tChange.length; j++) {
    const kNext = kPrev + delta[j]
    gamma[j] = (tChange[j] - mPrev) * (1 - kPrev / kNext)
    mPrev += gamma[j]
    kPrev = kNext
  }
  return gamma
}

/** Piecewise-logistic trend that saturates at `cap` (scaled; the floor is 0). */
export function logisticTrend(
  t: ArrayLike<number>,
  cap: ArrayLike<number>,
  k: number,
  m: number,
  delta: ArrayLike<number>,
  tChange: ArrayLike<number>,
): Float64Array {
  const gamma = logisticGamma(k, m, delta, tChange)
  const out = new Float64Array(t.length)
  let rate = k
  let offset = m
  let j = 0
  for (let i = 0; i < t.length; i++) {
    while (j < tChange.length && t[i] >= tChange[j]) {
      rate += delta[j]
      offset += gamma[j]
      j++
    }
    out[i] = cap[i] / (1 + Math.exp(-rate * (t[i] - offset)))
  }
  return out
}
