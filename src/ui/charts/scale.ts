// Small scale and tick helpers for the hand-rolled SVG charts.

export type Scale = (v: number) => number

/** Chart size and margins (CSS px). */
export interface Box {
  width: number
  height: number
  left: number
  right: number
  top: number
  bottom: number
}

export const innerW = (b: Box) => b.width - b.left - b.right
export const innerH = (b: Box) => b.height - b.top - b.bottom

export function linear(d0: number, d1: number, r0: number, r1: number): Scale {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0)
  return (v) => r0 + (v - d0) * k
}

/** Round tick values covering [min, max], about `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min]
  const raw = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const ticks: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return ticks
}

/** Extends [min, max] to the outer nice ticks, so the axis starts and ends on a label. */
export function niceDomain(min: number, max: number, count = 5): [number, number] {
  if (!(max > min)) return [min - 1, max + 1]
  const ticks = niceTicks(min, max, count)
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1
  return [ticks[0] > min ? ticks[0] - step : ticks[0], ticks[ticks.length - 1] < max ? ticks[ticks.length - 1] + step : ticks[ticks.length - 1]]
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MS_PER_DAY = 86_400_000
const ymd = (day: number) => {
  const d = new Date(day * MS_PER_DAY)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }
}
const dayOf = (y: number, m: number, d = 1) => Date.UTC(y, m, d) / MS_PER_DAY

export const formatDay = (day: number) => {
  const { y, m, d } = ymd(day)
  return `${MONTHS[m]} ${d}, ${y}`
}
export const formatDayShort = (day: number) => {
  const { m, d } = ymd(day)
  return `${MONTHS[m]} ${d}`
}
export const monthName = (m: number) => MONTHS[m]

/** Date ticks (days since epoch) for [d0, d1]: years, months or days, at most `max` of them. */
export function dateTicks(d0: number, d1: number, max = 8): { day: number; label: string }[] {
  // Month-based steps (1 month … 10 years): the first that fits. Fewer than 2 month ticks: use day ticks.
  for (const step of [1, 2, 3, 6, 12, 24, 60, 120]) {
    const ticks: { day: number; label: string }[] = []
    const a = ymd(d0)
    for (let i = a.y * 12 + a.m; ; i++) {
      const y = Math.floor(i / 12)
      const m = i % 12
      const day = dayOf(y, m)
      if (day > d1) break
      if (day >= d0 && i % step === 0) ticks.push({ day, label: step >= 12 ? String(y) : m === 0 ? `${MONTHS[m]} ${y}` : MONTHS[m] })
    }
    if (ticks.length < 2) break
    if (ticks.length <= max) return ticks
  }
  // Short ranges: day ticks.
  for (const step of [1, 2, 7, 14]) {
    if ((d1 - d0) / step > max) continue
    const ticks = []
    for (let day = Math.ceil(d0 / step) * step; day <= d1; day += step) ticks.push({ day, label: formatDayShort(day) })
    return ticks
  }
  return [{ day: d0, label: formatDayShort(d0) }]
}

export function linePath(xs: ArrayLike<number>, ys: ArrayLike<number>, x: Scale, y: Scale, from = 0, to = xs.length): string {
  let d = ''
  let pen = false
  for (let i = from; i < to; i++) {
    const v = ys[i]
    if (!Number.isFinite(v)) {
      pen = false
      continue
    }
    d += `${pen ? 'L' : 'M'}${x(xs[i]).toFixed(1)},${y(v).toFixed(1)}`
    pen = true
  }
  return d
}

export function areaPath(xs: ArrayLike<number>, lo: ArrayLike<number>, hi: ArrayLike<number>, x: Scale, y: Scale, from = 0, to = xs.length): string {
  if (to - from < 2) return ''
  let top = ''
  let bottom = ''
  for (let i = from; i < to; i++) top += `${i === from ? 'M' : 'L'}${x(xs[i]).toFixed(1)},${y(hi[i]).toFixed(1)}`
  for (let i = to - 1; i >= from; i--) bottom += `L${x(xs[i]).toFixed(1)},${y(lo[i]).toFixed(1)}`
  return top + bottom + 'Z'
}

/** First index with xs[i] >= v in an ascending array. */
export function bisect(xs: ArrayLike<number>, v: number): number {
  let lo = 0
  let hi = xs.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (xs[mid] < v) lo = mid + 1
    else hi = mid
  }
  return lo
}
