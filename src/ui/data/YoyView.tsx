import { useMemo, useState } from 'react'
import { DATA_TEXT } from '../../content/data'
import { NFL_YEAR_START_MONTH, type Yoy } from '../../sim/explore'
import { YAxis } from '../charts/Axes'
import { BarChart } from '../charts/MiniCharts'
import { innerH, innerW, linear, linePath, monthName, niceDomain, type Box } from '../charts/scale'
import { useWidth } from '../charts/useWidth'
import { useStageHeight } from '../present/stage'

/** Colour classes for highlighted seasons, in the order they were picked. */
const HL_CLASSES = 6
const hlClass = (k: number) => `yoy-c${k % HL_CLASSES}`

/** x ticks: the first slot of each month (May … April). */
function monthTicks(res: Yoy['res']): { slot: number; label: string }[] {
  return Array.from({ length: 12 }, (_, k) => {
    const m = (NFL_YEAR_START_MONTH + k) % 12
    if (res === 'monthly') return { slot: k, label: monthName(m) }
    // Reference year 2001/02 (no leap day): days from May 1 to the 1st of the month, in weeks.
    const offset = (Date.UTC(m < NFL_YEAR_START_MONTH ? 2002 : 2001, m, 1) - Date.UTC(2001, NFL_YEAR_START_MONTH, 1)) / 86_400_000
    return { slot: Math.round(offset / 7), label: monthName(m) }
  })
}

/** Hover title of a slot, e.g. "October" or "Week 23 (from Oct 2)". */
function slotLabel(slot: number, res: Yoy['res']): string {
  if (res === 'monthly') return monthName((NFL_YEAR_START_MONTH + slot) % 12)
  const d = new Date(Date.UTC(2001, NFL_YEAR_START_MONTH, 1 + slot * 7))
  return `Week ${slot + 1} (from ${monthName(d.getUTCMonth())} ${d.getUTCDate()})`
}

export function YoyView({ yoy, highlight, setHighlight }: { yoy: Yoy; highlight: string[]; setHighlight: (h: string[]) => void }) {
  const toggle = (label: string) => setHighlight(highlight.includes(label) ? highlight.filter((h) => h !== label) : [...highlight, label])
  const full = yoy.seasons.filter((s) => s.complete).length
  const height = useStageHeight(400, 180)
  return (
    <>
      <p className="data-lead">{DATA_TEXT.yoyLead}</p>
      <YoyChart yoy={yoy} highlight={highlight} height={height} />
      <div className="season-chips" role="group" aria-label="Highlight seasons">
        {yoy.seasons.map((s) => {
          const k = highlight.indexOf(s.label)
          return (
            <button key={s.label} className={'season-chip' + (k >= 0 ? ' on' : '')} aria-pressed={k >= 0} onClick={() => toggle(s.label)} title={s.complete ? undefined : 'Only part of this NFL year is in the data'}>
              <span className={'swatch ' + (k >= 0 ? hlClass(k) : 'yoy-off')} /> {s.label}
              {!s.complete && <span className="muted"> (part)</span>}
            </button>
          )
        })}
        {highlight.length > 0 && (
          <button className="link-btn small" onClick={() => setHighlight([])}>
            clear
          </button>
        )}
      </div>
      <p className="caption muted">{DATA_TEXT.yoyCaption}</p>

      <section id="level-chart" className="level-chart">
        <h3>{DATA_TEXT.levelTitle}</h3>
        <BarChart
          categories={yoy.seasons.map((s) => s.label.replace(/^20/, '’'))}
          titles={yoy.seasons.map((s) => (s.complete ? `NFL year ${s.label}` : `NFL year ${s.label} (only part of the year)`))}
          groups={[{ name: 'Average interest', values: yoy.seasons.map((s) => s.mean), className: 'fill-level' }]}
          format={(v) => v.toFixed(1)}
          yTitle="Average interest"
          height={240}
        />
        <p className="caption muted">
          {DATA_TEXT.levelCaption} ({full} complete NFL years.)
        </p>
      </section>
    </>
  )
}

function YoyChart({ yoy, highlight, height = 400 }: { yoy: Yoy; highlight: string[]; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number>()
  const box: Box = { width, height, left: 48, right: 12, top: 12, bottom: 28 }
  const domain = useMemo(() => niceDomain(0, Math.max(1, ...yoy.seasons.flatMap((s) => s.values.filter(Number.isFinite)))), [yoy])
  const x = linear(0, yoy.slots - 1, box.left, box.width - box.right)
  const y = linear(domain[0], domain[1], box.height - box.bottom, box.top)
  const slots = useMemo(() => Array.from({ length: yoy.slots }, (_, k) => k), [yoy.slots])
  const shown = highlight.map((h) => yoy.seasons.find((s) => s.label === h)).filter((s) => s !== undefined)

  return (
    <div className="mini-chart" ref={ref}>
      <svg
        width={width}
        height={height}
        className="chart"
        role="img"
        aria-label="Search interest per NFL year, May to April"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - rect.left) / rect.width) * width
          setHover(Math.min(yoy.slots - 1, Math.max(0, Math.round(((px - box.left) / innerW(box)) * (yoy.slots - 1)))))
        }}
        onPointerLeave={() => setHover(undefined)}
      >
        <YAxis box={box} y={y} domain={domain} title="Search interest" />
        <g className="axis">
          {monthTicks(yoy.res).map((t) => (
            <g key={t.label}>
              <line className="tick" x1={x(t.slot)} x2={x(t.slot)} y1={height - box.bottom} y2={height - box.bottom + 4} />
              <text x={x(t.slot)} y={height - box.bottom + 16} textAnchor="middle">
                {t.label}
              </text>
            </g>
          ))}
        </g>
        {yoy.seasons
          .filter((s) => !highlight.includes(s.label))
          .map((s) => (
            <path key={s.label} className="yoy-other" d={linePath(slots, s.values, x, y)} />
          ))}
        <path className="yoy-avg" d={linePath(slots, yoy.average, x, y)} />
        {shown.map((s) => (
          <path key={s.label} className={'yoy-hl ' + hlClass(highlight.indexOf(s.label))} d={linePath(slots, s.values, x, y)} />
        ))}
        {hover !== undefined && (
          <g className="hover">
            <line x1={x(hover)} x2={x(hover)} y1={box.top} y2={box.top + innerH(box)} />
          </g>
        )}
      </svg>
      {hover !== undefined && (
        <div className="mini-readout">
          <b>{slotLabel(hover, yoy.res)}</b>
          <span>
            <span className="swatch yoy-avg-key" /> average: {yoy.average[hover].toFixed(1)}
          </span>
          {shown.map((s) => (
            <span key={s.label}>
              <span className={'swatch ' + hlClass(highlight.indexOf(s.label))} /> {s.label}: {Number.isFinite(s.values[hover]) ? s.values[hover].toFixed(1) : '–'}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
