import { useMemo, useRef, useState } from 'react'
import type { FitResult } from '../../sim/types'
import { DateAxis, YAxis } from '../charts/Axes'
import { areaPath, bisect, formatDay, innerH, innerW, linear, linePath, niceDomain, type Box } from '../charts/scale'
import { useWidth } from '../charts/useWidth'

interface Props {
  result: FitResult
  /** Visible range in days (inclusive). */
  from: number
  to: number
  /** Also draw the model's fit on the training data (thin line). */
  showFit: boolean
  /** Draw the part of the band that comes from trend uncertainty (future rows only). */
  showTrendBand?: boolean
  onZoom: (from: number, to: number) => void
  height?: number
}

const MIN_ZOOM_DAYS = 7
const MARGIN = { left: 48, right: 12, top: 14, bottom: 28 }

const scales = (box: Box, d0: number, d1: number, domain: [number, number]) => ({
  x: linear(d0, Math.max(d1, d0 + 1), box.left, box.width - box.right),
  y: linear(domain[0], domain[1], box.height - box.bottom, box.top),
})

export function ForecastChart({ result: r, from, to, showFit, showTrendBand = false, onZoom, height = 420 }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number>()
  const [drag, setDrag] = useState<{ a: number; b: number }>()

  const box: Box = { width, height, ...MARGIN }
  const i0 = bisect(r.day, from)
  const i1 = Math.max(i0 + 1, bisect(r.day, to + 1))
  const d0 = r.day[i0]
  const d1 = r.day[i1 - 1]

  const domain = useMemo(() => {
    let lo = 0
    let hi = 1
    for (let i = i0; i < i1; i++) {
      for (const v of [r.y[i], r.yhatLower[i], r.yhatUpper[i], r.yhat[i]]) {
        if (!Number.isFinite(v)) continue
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
    }
    return niceDomain(lo, hi)
  }, [r, i0, i1])

  const { x, y } = scales(box, d0, d1, domain)
  const split = r.nTrain
  const validation = r.config.validation
  const hasWindow = split < i1

  const paths = useMemo(() => {
    const { x, y } = scales({ width, height, ...MARGIN }, d0, d1, domain)
    const trainEnd = Math.min(r.nTrain, i1)
    const winStart = Math.max(r.nTrain, i0)
    return {
      band: areaPath(r.day, r.yhatLower, r.yhatUpper, x, y, i0, i1),
      // In the history the trend-only band is the yhat line itself, so start at the last training day.
      trendBand: showTrendBand && winStart < i1 ? areaPath(r.day, r.trendOnlyLower, r.trendOnlyUpper, x, y, Math.max(i0, winStart - 1), i1) : '',
      train: linePath(r.day, r.y, x, y, i0, trainEnd),
      fit: showFit && i0 < trainEnd ? linePath(r.day, r.yhat, x, y, i0, trainEnd) : '',
      // Start the prediction at the last training day, so the line joins the history.
      pred: winStart < i1 ? linePath(r.day, r.yhat, x, y, Math.max(i0, winStart - 1), i1) : '',
    }
  }, [r, i0, i1, d0, d1, width, height, domain, showFit, showTrendBand])

  const pxPerDay = innerW(box) / Math.max(1, d1 - d0)
  const dotR = Math.min(3.5, Math.max(1.1, pxPerDay * 0.4))

  // Pointer → day, measured relative to the rendered size so it also works under presenter zoom.
  const dayAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = ((clientX - rect.left) / rect.width) * width
    const t = (px - box.left) / innerW(box)
    return Math.round(d0 + Math.min(1, Math.max(0, t)) * (d1 - d0))
  }

  const onMove = (e: React.PointerEvent) => {
    const day = dayAt(e.clientX)
    setHover(Math.min(i1 - 1, Math.max(i0, bisect(r.day, day))))
    if (drag) setDrag({ ...drag, b: day })
  }
  const onUp = () => {
    if (drag && Math.abs(drag.b - drag.a) >= MIN_ZOOM_DAYS) onZoom(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b))
    setDrag(undefined)
  }

  const hx = hover !== undefined ? x(r.day[hover]) : 0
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
          const a = dayAt(e.clientX)
          setDrag({ a, b: a })
        }}
        onPointerUp={onUp}
        role="img"
        aria-label={validation ? 'Actual vs. predicted search interest' : 'Search interest forecast'}
      >
        <YAxis box={box} y={y} domain={domain} title="Search interest" />
        <DateAxis box={box} x={x} d0={d0} d1={d1} />
        {hasWindow && split > i0 && (
          <g className="split">
            <rect x={x(r.day[split])} y={box.top} width={Math.max(0, box.width - box.right - x(r.day[split]))} height={innerH(box)} />
            <line x1={x(r.day[split])} x2={x(r.day[split])} y1={box.top} y2={box.height - box.bottom} />
            <text x={x(r.day[split]) - 6} y={box.top + 10} textAnchor="end">
              training
            </text>
            <text x={x(r.day[split]) + 6} y={box.top + 10}>
              {validation ? 'validation' : 'forecast'}
            </text>
          </g>
        )}
        <path className="band" d={paths.band} />
        {paths.trendBand && <path className="band-trend" d={paths.trendBand} />}
        <path className="line-actual" d={paths.train} />
        {paths.fit && <path className="line-fit" d={paths.fit} />}
        {validation && hasWindow && (
          <g className="truth">
            {Array.from({ length: i1 - Math.max(split, i0) }, (_, k) => {
              const i = Math.max(split, i0) + k
              return <circle key={i} cx={x(r.day[i])} cy={y(r.y[i])} r={dotR} />
            })}
          </g>
        )}
        <path className="line-pred" d={paths.pred} />
        {hover !== undefined && (
          <g className="hover">
            <line x1={hx} x2={hx} y1={box.top} y2={box.height - box.bottom} />
            {Number.isFinite(r.y[hover]) && <circle className="dot-actual" cx={hx} cy={y(r.y[hover])} r={4} />}
            <circle className="dot-pred" cx={hx} cy={y(r.yhat[hover])} r={4} />
          </g>
        )}
        {drag && Math.abs(drag.b - drag.a) > 0 && <rect className="brush" x={x(Math.min(drag.a, drag.b))} y={box.top} width={Math.abs(x(drag.b) - x(drag.a))} height={innerH(box)} />}
      </svg>
      {hover !== undefined && !drag && <Tooltip r={r} i={hover} left={hx} width={width} showTrendBand={showTrendBand} />}
    </div>
  )
}

function Tooltip({ r, i, left, width, showTrendBand }: { r: FitResult; i: number; left: number; width: number; showTrendBand: boolean }) {
  const actual = r.y[i]
  const pred = r.yhat[i]
  const has = Number.isFinite(actual)
  const delta = actual - pred
  const flip = left > width * 0.6
  return (
    <div className="chart-tip" style={flip ? { right: width - left + 12 } : { left: left + 12 }}>
      <div className="tip-title">
        {formatDay(r.day[i])} <span className="muted">· {i < r.nTrain ? 'training' : r.config.validation ? 'validation' : 'forecast'}</span>
      </div>
      <table>
        <tbody>
          {has && <Row label="Actual" value={actual.toFixed(1)} />}
          <Row label="Predicted" value={pred.toFixed(1)} />
          <Row label="80% interval" value={`${r.yhatLower[i].toFixed(1)} – ${r.yhatUpper[i].toFixed(1)}`} />
          {showTrendBand && i >= r.nTrain && <Row label="From the trend" value={`${r.trendOnlyLower[i].toFixed(1)} – ${r.trendOnlyUpper[i].toFixed(1)}`} />}
          {has && <Row label="Delta" value={(delta >= 0 ? '+' : '') + delta.toFixed(1)} />}
          {has && actual !== 0 && <Row label="Error" value={`${((Math.abs(delta) / actual) * 100).toFixed(1)}%`} />}
        </tbody>
      </table>
    </div>
  )
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <tr>
    <td className="muted">{label}</td>
    <td>{value}</td>
  </tr>
)
