import { useMemo, useRef, useState } from 'react'
import type { FitResult } from '../../sim/types'
import { DateAxis, YAxis } from '../charts/Axes'
import { areaPath, bisect, formatDay, innerH, innerW, linear, linePath, niceDomain, type Box } from '../charts/scale'
import { useWidth } from '../charts/useWidth'

interface Props {
  /** Two fits over the same rows (see aligned()). */
  a: FitResult
  b: FitResult
  /** Visible range in days (inclusive). */
  from: number
  to: number
  /** Draw both 80% intervals. */
  bands: boolean
  onZoom: (from: number, to: number) => void
  height?: number
}

const MIN_ZOOM_DAYS = 7
const MARGIN = { left: 48, right: 12, top: 14, bottom: 28 }

const scales = (box: Box, d0: number, d1: number, domain: [number, number]) => ({
  x: linear(d0, Math.max(d1, d0 + 1), box.left, box.width - box.right),
  y: linear(domain[0], domain[1], box.height - box.bottom, box.top),
})

/** Both models' predictions over the data: A solid, B dashed, held-out days as dots. */
export function CompareChart({ a, b, from, to, bands, onZoom, height = 400 }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number>()
  const [drag, setDrag] = useState<{ a: number; b: number }>()

  const box: Box = { width, height, ...MARGIN }
  const days = a.day
  const i0 = bisect(days, from)
  const i1 = Math.max(i0 + 1, bisect(days, to + 1))
  const d0 = days[i0]
  const d1 = days[i1 - 1]
  const split = a.nTrain
  const validation = a.config.validation

  const domain = useMemo(() => {
    let lo = 0
    let hi = 1
    const cols = [a.y, a.yhat, b.yhat, ...(bands ? [a.yhatLower, a.yhatUpper, b.yhatLower, b.yhatUpper] : [])]
    for (let i = i0; i < i1; i++)
      for (const col of cols) {
        // Before the split only the data is drawn.
        if (i < split - 1 && col !== a.y) continue
        const v = col[i]
        if (Number.isFinite(v)) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)]
      }
    return niceDomain(lo, hi)
  }, [a, b, i0, i1, split, bands])

  const { x, y } = scales(box, d0, d1, domain)

  const paths = useMemo(() => {
    const { x, y } = scales({ width, height, ...MARGIN }, d0, d1, domain)
    const trainEnd = Math.min(split, i1)
    // Predictions start at the last training day, so they join the history.
    const p0 = Math.max(i0, split - 1)
    const has = split < i1
    return {
      train: linePath(days, a.y, x, y, i0, trainEnd),
      bandA: bands && has ? areaPath(days, a.yhatLower, a.yhatUpper, x, y, p0, i1) : '',
      bandB: bands && has ? areaPath(days, b.yhatLower, b.yhatUpper, x, y, p0, i1) : '',
      predA: has ? linePath(days, a.yhat, x, y, p0, i1) : '',
      predB: has ? linePath(days, b.yhat, x, y, p0, i1) : '',
    }
  }, [a, b, days, split, i0, i1, d0, d1, width, height, domain, bands])

  const pxPerDay = innerW(box) / Math.max(1, d1 - d0)
  const dotR = Math.min(3.5, Math.max(1.1, pxPerDay * 0.4))

  const dayAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = ((clientX - rect.left) / rect.width) * width
    const t = (px - box.left) / innerW(box)
    return Math.round(d0 + Math.min(1, Math.max(0, t)) * (d1 - d0))
  }
  const onMove = (e: React.PointerEvent) => {
    const day = dayAt(e.clientX)
    setHover(Math.min(i1 - 1, Math.max(i0, bisect(days, day))))
    if (drag) setDrag({ ...drag, b: day })
  }
  const onUp = () => {
    if (drag && Math.abs(drag.b - drag.a) >= MIN_ZOOM_DAYS) onZoom(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b))
    setDrag(undefined)
  }

  const hx = hover !== undefined ? x(days[hover]) : 0
  const showPred = hover !== undefined && hover >= split - 1
  return (
    <div className="forecast-chart" ref={wrapRef}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="chart"
        onPointerMove={onMove}
        onPointerLeave={() => {
          setHover(undefined)
          setDrag(undefined)
        }}
        onPointerDown={(e) => {
          ;(e.target as Element).setPointerCapture?.(e.pointerId)
          const d = dayAt(e.clientX)
          setDrag({ a: d, b: d })
        }}
        onPointerUp={onUp}
        role="img"
        aria-label="Predictions of model A and model B"
      >
        <YAxis box={box} y={y} domain={domain} title="Search interest" />
        <DateAxis box={box} x={x} d0={d0} d1={d1} />
        {split < i1 && split > i0 && (
          <g className="split">
            <rect x={x(days[split])} y={box.top} width={Math.max(0, box.width - box.right - x(days[split]))} height={innerH(box)} />
            <line x1={x(days[split])} x2={x(days[split])} y1={box.top} y2={box.height - box.bottom} />
            <text x={x(days[split]) - 6} y={box.top + 10} textAnchor="end">
              training
            </text>
            <text x={x(days[split]) + 6} y={box.top + 10}>
              {validation ? 'validation' : 'forecast'}
            </text>
          </g>
        )}
        {paths.bandA && <path className="band" d={paths.bandA} />}
        {paths.bandB && <path className="band-b" d={paths.bandB} />}
        <path className="line-actual" d={paths.train} />
        {validation && split < i1 && (
          <g className="truth">
            {Array.from({ length: i1 - Math.max(split, i0) }, (_, k) => {
              const i = Math.max(split, i0) + k
              return <circle key={i} cx={x(days[i])} cy={y(a.y[i])} r={dotR} />
            })}
          </g>
        )}
        <path className="line-a" d={paths.predA} />
        <path className="line-b" d={paths.predB} />
        {hover !== undefined && (
          <g className="hover">
            <line x1={hx} x2={hx} y1={box.top} y2={box.height - box.bottom} />
            {Number.isFinite(a.y[hover]) && <circle className="dot-actual" cx={hx} cy={y(a.y[hover])} r={4} />}
            {showPred && <circle className="dot-a" cx={hx} cy={y(a.yhat[hover])} r={4} />}
            {showPred && <circle className="dot-b" cx={hx} cy={y(b.yhat[hover])} r={4} />}
          </g>
        )}
        {drag && Math.abs(drag.b - drag.a) > 0 && <rect className="brush" x={x(Math.min(drag.a, drag.b))} y={box.top} width={Math.abs(x(drag.b) - x(drag.a))} height={innerH(box)} />}
      </svg>
      {hover !== undefined && !drag && <Tooltip a={a} b={b} i={hover} left={hx} width={width} />}
    </div>
  )
}

function Tooltip({ a, b, i, left, width }: { a: FitResult; b: FitResult; i: number; left: number; width: number }) {
  const actual = a.y[i]
  const has = Number.isFinite(actual)
  const inWindow = i >= a.nTrain
  const flip = left > width * 0.6
  const err = (r: FitResult) => Math.abs(actual - r.yhat[i])
  return (
    <div className="chart-tip" style={flip ? { right: width - left + 12 } : { left: left + 12 }}>
      <div className="tip-title">
        {formatDay(a.day[i])} <span className="muted">· {inWindow ? (a.config.validation ? 'validation' : 'forecast') : 'training'}</span>
      </div>
      <table>
        <thead>
          <tr>
            <td />
            <td>
              <span className="ab-tag a">A</span>
            </td>
            <td>
              <span className="ab-tag b">B</span>
            </td>
          </tr>
        </thead>
        <tbody>
          {has && (
            <tr>
              <td className="muted">Actual</td>
              <td colSpan={2}>{actual.toFixed(1)}</td>
            </tr>
          )}
          <tr>
            <td className="muted">{inWindow ? 'Predicted' : 'Fitted'}</td>
            <td>{a.yhat[i].toFixed(1)}</td>
            <td>{b.yhat[i].toFixed(1)}</td>
          </tr>
          {has && (
            <tr>
              <td className="muted">Error (abs.)</td>
              <td className={err(a) < err(b) ? 'win' : ''}>{err(a).toFixed(1)}</td>
              <td className={err(b) < err(a) ? 'win' : ''}>{err(b).toFixed(1)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
