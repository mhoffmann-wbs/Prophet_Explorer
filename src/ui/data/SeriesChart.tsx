import { useMemo, useRef, useState } from 'react'
import { eventsBetween, phaseSegments, type Points, type Resolution } from '../../sim/explore'
import { phaseOf, PHASE_LABEL } from '../../sim/nfl/calendar'
import { DateAxis, YAxis } from '../charts/Axes'
import { bisect, formatDay, innerH, innerW, linear, linePath, monthName, niceDomain, type Box } from '../charts/scale'
import { useWidth } from '../charts/useWidth'

interface Props {
  points: Points
  res: Resolution
  /** Visible range in days (inclusive). */
  from: number
  to: number
  phases: boolean
  events: boolean
  onZoom: (from: number, to: number) => void
  height?: number
}

const MIN_ZOOM_DAYS = 14
const MARGIN = { left: 48, right: 12, top: 22, bottom: 28 }
const PHASE_CLASS = { pre: 'phase-pre', regular: 'phase-regular', post: 'phase-post' } as const
const MS_PER_DAY = 86_400_000

/** What a bin's start day stands for: the day, the week starting on it, or its month. */
function binLabel(day: number, res: Resolution): string {
  if (res === 'daily') return formatDay(day)
  if (res === 'weekly') return `Week of ${formatDay(day)}`
  const d = new Date(day * MS_PER_DAY)
  return `${monthName(d.getUTCMonth())} ${d.getUTCFullYear()}`
}
const binEnd = (day: number, res: Resolution) => {
  if (res === 'daily') return day
  if (res === 'weekly') return day + 6
  const d = new Date(day * MS_PER_DAY)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / MS_PER_DAY - 1
}

/** The search-interest series with NFL phases shaded behind it and the Super Bowls and Drafts marked. */
export function SeriesChart({ points: p, res, from, to, phases, events, onZoom, height = 420 }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number>()
  const [drag, setDrag] = useState<{ a: number; b: number }>()

  const box: Box = { width, height, ...MARGIN }
  const d1 = Math.max(to, from + 1)
  const x = linear(from, d1, box.left, box.width - box.right)
  const domain = useMemo(() => niceDomain(0, Math.max(1, ...p.y)), [p])
  const y = linear(domain[0], domain[1], box.height - box.bottom, box.top)

  const segments = useMemo(() => (phases ? phaseSegments(from, to).filter((s) => s.phase !== 'off') : []), [phases, from, to])
  const marks = useMemo(() => (events ? eventsBetween(from, to) : []), [events, from, to])
  const path = useMemo(
    () => linePath(p.day, p.y, linear(from, d1, MARGIN.left, width - MARGIN.right), linear(domain[0], domain[1], height - MARGIN.bottom, MARGIN.top)),
    [p, from, d1, width, height, domain],
  )
  // Event labels only where they don't collide.
  const labelEvents = marks.length > 0 && innerW(box) / marks.length > 46

  const dayAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = ((clientX - rect.left) / rect.width) * width
    const t = (px - box.left) / innerW(box)
    return Math.round(from + Math.min(1, Math.max(0, t)) * (d1 - from))
  }
  const onMove = (e: React.PointerEvent) => {
    const day = dayAt(e.clientX)
    if (p.day.length) {
      const i = Math.min(p.day.length - 1, bisect(p.day, day + 1) - 1)
      setHover(Math.max(0, i))
    }
    if (drag) setDrag({ ...drag, b: day })
  }
  const onUp = () => {
    if (drag && Math.abs(drag.b - drag.a) >= MIN_ZOOM_DAYS) onZoom(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b))
    setDrag(undefined)
  }

  const hx = hover !== undefined ? x(p.day[hover]) : 0
  const pxPerPoint = innerW(box) / Math.max(1, p.day.length)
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
        aria-label="Daily Google search interest for NFL"
      >
        {segments.map((s) => (
          <rect key={s.from} className={PHASE_CLASS[s.phase as keyof typeof PHASE_CLASS]} x={x(s.from)} y={box.top} width={Math.max(0.5, x(s.to + 1) - x(s.from))} height={innerH(box)} />
        ))}
        <YAxis box={box} y={y} domain={domain} title="Search interest" />
        <DateAxis box={box} x={x} d0={from} d1={d1} />
        <path className={'line-data' + (pxPerPoint > 3 ? ' thick' : '')} d={path} />
        {marks.map((m) => (
          <g key={m.day} className={'event-mark ' + m.kind}>
            <line x1={x(m.day)} x2={x(m.day)} y1={box.top} y2={box.height - box.bottom} />
            {labelEvents && (
              <text x={x(m.day)} y={box.top - 6} textAnchor="middle">
                {m.kind === 'draft' ? 'Draft' : 'SB'}
              </text>
            )}
          </g>
        ))}
        {hover !== undefined && (
          <g className="hover">
            <line x1={hx} x2={hx} y1={box.top} y2={box.height - box.bottom} />
            <circle className="dot-pred" cx={hx} cy={y(p.y[hover])} r={4} />
          </g>
        )}
        {drag && Math.abs(drag.b - drag.a) > 0 && <rect className="brush" x={x(Math.min(drag.a, drag.b))} y={box.top} width={Math.abs(x(drag.b) - x(drag.a))} height={innerH(box)} />}
      </svg>
      {hover !== undefined && !drag && <Tip p={p} i={hover} res={res} left={hx} width={width} />}
    </div>
  )
}

function Tip({ p, i, res, left, width }: { p: Points; i: number; res: Resolution; left: number; width: number }) {
  const day = p.day[i]
  const ev = eventsBetween(day, binEnd(day, res))
  const flip = left > width * 0.6
  return (
    <div className="chart-tip" style={flip ? { right: width - left + 12 } : { left: left + 12 }}>
      <div className="tip-title">{binLabel(day, res)}</div>
      <table>
        <tbody>
          <tr>
            <td className="muted">{res === 'daily' ? 'Search interest' : `Average of ${p.n[i]} days`}</td>
            <td>{p.y[i].toFixed(1)}</td>
          </tr>
          {res === 'daily' && (
            <tr>
              <td className="muted">NFL phase</td>
              <td>{PHASE_LABEL[phaseOf(day)]}</td>
            </tr>
          )}
          {ev.map((e) => (
            <tr key={e.day}>
              <td className="muted">Event</td>
              <td>{e.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
