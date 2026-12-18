import { useState, type ReactNode } from 'react'
import { DateAxis, YAxis } from './Axes'
import { bisect, formatDay, innerH, innerW, linear, linePath, niceDomain, type Box } from './scale'
import { useWidth } from './useWidth'

export interface LineSeries {
  ys: ArrayLike<number>
  className: string
  /** Row range to draw (default: all). */
  from?: number
  to?: number
  dashed?: boolean
}

interface LineChartProps {
  days: ArrayLike<number>
  series: LineSeries[]
  format: (v: number) => string
  yTitle?: string
  height?: number
  /** Vertical marker (e.g. the train/forecast split or an event day). */
  marker?: { day: number; label?: string }
  /** Extra marks, e.g. changepoint ticks or dots; gets the x scale, the plot box and the y scale. */
  overlay?: (x: (d: number) => number, box: Box, y: (v: number) => number) => ReactNode
  /** Drawn behind the lines (e.g. shaded phases); same arguments as overlay. */
  underlay?: (x: (d: number) => number, box: Box, y: (v: number) => number) => ReactNode
  /** Custom x labels instead of dates. */
  xTicks?: { day: number; label: string }[]
  /** Include 0 in the y range (default true; off for levels like the trend). */
  zero?: boolean
}

/** A compact line chart over days with hover readout. */
export function LineChart({ days, series, format, yTitle, height = 220, marker, overlay, underlay, xTicks, zero = true }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>(400)
  const [hover, setHover] = useState<number>()
  const box: Box = { width, height, left: 60, right: 10, top: 10, bottom: 26 }
  let lo = zero ? 0 : Infinity
  let hi = zero ? 0 : -Infinity
  for (const s of series) for (let i = s.from ?? 0; i < (s.to ?? days.length); i++) if (Number.isFinite(s.ys[i])) [lo, hi] = [Math.min(lo, s.ys[i]), Math.max(hi, s.ys[i])]
  const domain = niceDomain(lo, hi === lo ? lo + 1 : hi, 4)
  const d0 = days[0]
  const d1 = days[days.length - 1]
  const x = linear(d0, d1, box.left, box.width - box.right)
  const y = linear(domain[0], domain[1], box.height - box.bottom, box.top)
  const main = series[0]

  return (
    <div className="mini-chart" ref={ref}>
      <svg
        width={width}
        height={height}
        className="chart"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - rect.left) / rect.width) * width
          const day = d0 + ((px - box.left) / innerW(box)) * (d1 - d0)
          setHover(Math.min(days.length - 1, Math.max(0, bisect(days, day))))
        }}
        onPointerLeave={() => setHover(undefined)}
      >
        {underlay?.(x, box, y)}
        <YAxis box={box} y={y} domain={domain} format={format} title={yTitle} count={4} />
        {xTicks ? (
          <g className="axis">
            {xTicks.map((t) => (
              <text key={t.day} x={x(t.day)} y={height - box.bottom + 16} textAnchor="middle">
                {t.label}
              </text>
            ))}
          </g>
        ) : (
          <DateAxis box={box} x={x} d0={d0} d1={d1} />
        )}
        {marker && (
          <g className="marker">
            <line x1={x(marker.day)} x2={x(marker.day)} y1={box.top} y2={box.height - box.bottom} />
            {marker.label && (
              <text x={x(marker.day) + 4} y={box.top + 9}>
                {marker.label}
              </text>
            )}
          </g>
        )}
        {series.map((s, k) => (
          <path key={k} className={s.className + (s.dashed ? ' dashed' : '')} d={linePath(days, s.ys, x, y, s.from, s.to)} />
        ))}
        {overlay?.(x, box, y)}
        {hover !== undefined && Number.isFinite(main.ys[hover]) && (
          <g className="hover">
            <line x1={x(days[hover])} x2={x(days[hover])} y1={box.top} y2={box.height - box.bottom} />
            <circle className={main.className} cx={x(days[hover])} cy={y(main.ys[hover])} r={3.5} />
            <text x={x(days[hover]) + (x(days[hover]) > width * 0.6 ? -6 : 6)} y={box.top + innerH(box) - 4} textAnchor={x(days[hover]) > width * 0.6 ? 'end' : 'start'}>
              {xTicks ? '' : formatDay(days[hover]) + ': '}
              {format(main.ys[hover])}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

export interface BarGroup {
  name: string
  values: number[]
  className: string
}

interface BarChartProps {
  categories: string[]
  groups: BarGroup[]
  format: (v: number) => string
  yTitle?: string
  height?: number
  /** Hover text per category (e.g. a holiday's name). */
  titles?: string[]
  /** Category index to emphasise (e.g. the event day). */
  highlight?: number
}

/** Bars per category, side by side per group, around a zero line. */
export function BarChart({ categories, groups, format, yTitle, height = 220, titles, highlight }: BarChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>(400)
  const [hover, setHover] = useState<number>()
  const box: Box = { width, height, left: 60, right: 10, top: 10, bottom: 26 }
  let lo = 0
  let hi = 0
  for (const g of groups) for (const v of g.values) if (Number.isFinite(v)) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)]
  const domain = niceDomain(lo, hi === lo ? lo + 1 : hi, 4)
  const y = linear(domain[0], domain[1], box.height - box.bottom, box.top)
  const slot = innerW(box) / Math.max(1, categories.length)
  const barW = Math.max(2, (slot * 0.78) / groups.length)
  const labelEvery = Math.max(1, Math.ceil(categories.length / Math.max(1, Math.floor(innerW(box) / 44))))

  return (
    <div className="mini-chart" ref={ref}>
      <svg width={width} height={height} className="chart" onPointerLeave={() => setHover(undefined)}>
        <YAxis box={box} y={y} domain={domain} format={format} title={yTitle} count={4} />
        {categories.map((cat, c) => {
          const x0 = box.left + c * slot + slot * 0.11
          return (
            <g key={c} onPointerEnter={() => setHover(c)}>
              <rect className="bar-hit" x={box.left + c * slot} y={box.top} width={slot} height={innerH(box)} />
              {c === highlight && <rect className="bar-highlight" x={box.left + c * slot} y={box.top} width={slot} height={innerH(box)} />}
              {groups.map((g, k) => {
                const v = g.values[c]
                if (!Number.isFinite(v)) return null
                return <rect key={k} className={'bar ' + g.className} x={x0 + k * barW} y={Math.min(y(v), y(0))} width={barW - 1} height={Math.abs(y(v) - y(0))} />
              })}
              {c % labelEvery === 0 && (
                <text className="axis-label" x={box.left + (c + 0.5) * slot} y={height - box.bottom + 16} textAnchor="middle">
                  {cat}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hover !== undefined && (
        <div className="mini-readout">
          <b>{titles?.[hover] ?? categories[hover]}</b>
          {groups.map((g) => (
            <span key={g.name}>
              <span className={'swatch ' + g.className} /> {groups.length > 1 ? `${g.name}: ` : ''}
              {format(g.values[hover])}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
