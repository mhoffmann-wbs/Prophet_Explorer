// Seeded random numbers, so the same config always draws the same uncertainty band.

/** mulberry32: small, fast, good enough for simulation. Returns uniform numbers in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Standard normal via Box-Muller. */
export function normal(rand: () => number): number {
  const u = 1 - rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}

/** Laplace(0, b) via the inverse CDF. */
export function laplace(rand: () => number, b: number): number {
  const u = rand() - 0.5
  return -b * Math.sign(u) * Math.log(1 - 2 * Math.abs(u))
}

/** numpy.percentile with linear interpolation, on an already sorted array. */
export function percentileSorted(sorted: ArrayLike<number>, p: number): number {
  const pos = (p / 100) * (sorted.length - 1)
  const lo = Math.floor(pos)
  const hi = Math.min(lo + 1, sorted.length - 1)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}
