import { dateTicks, innerH, innerW, niceTicks, type Box, type Scale } from './scale'
import './charts.css'

/** Horizontal grid lines with labels on the left, plus an optional axis title. */
export function YAxis({ box, y, domain, format = (v) => String(v), title, count = 5 }: { box: Box; y: Scale; domain: [number, number]; format?: (v: number) => string; title?: string; count?: number }) {
  const ticks = niceTicks(domain[0], domain[1], count)
  return (
    <g className="axis">
      {ticks.map((v) => (
        <g key={v}>
          <line className={v === 0 ? 'zero' : 'grid'} x1={box.left} x2={box.width - box.right} y1={y(v)} y2={y(v)} />
          <text x={box.left - 6} y={y(v)} dy="0.32em" textAnchor="end">
            {format(v)}
          </text>
        </g>
      ))}
      {title && (
        <text className="axis-title" transform={`translate(12 ${box.top + innerH(box) / 2}) rotate(-90)`} textAnchor="middle">
          {title}
        </text>
      )}
    </g>
  )
}

/** Date labels along the bottom. */
export function DateAxis({ box, x, d0, d1 }: { box: Box; x: Scale; d0: number; d1: number }) {
  const ticks = dateTicks(d0, d1, Math.max(2, Math.floor(innerW(box) / 80)))
  const yb = box.height - box.bottom
  return (
    <g className="axis">
      {ticks.map((t) => (
        <g key={t.day}>
          <line className="tick" x1={x(t.day)} x2={x(t.day)} y1={yb} y2={yb + 4} />
          <text x={x(t.day)} y={yb + 16} textAnchor="middle">
            {t.label}
          </text>
        </g>
      ))}
    </g>
  )
}
