import type { ReactNode } from 'react'
import { DECOMP } from '../../content/model'
import { toDay } from '../../sim/data'
import { REGRESSOR, seasonalitiesOf } from '../../sim/features'
import { phaseOf, SEASONS } from '../../sim/nfl/calendar'
import type { FitResult } from '../../sim/types'
import { BarChart, LineChart, type BarGroup } from '../charts/MiniCharts'
import { formatDay, formatDayShort, monthName } from '../charts/scale'
import { regressorCoefficient } from './derive'

const NFL_EVENTS = new Set(['superbowl', 'nfl_draft'])
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Monday = 0 (1970-01-01, day 0, was a Thursday). */
const weekdayOf = (day: number) => (day + 3) % 7

/** Formats a component value: points for additive components, % of the trend for multiplicative ones. */
function formatter(r: FitResult, component: string) {
  const mult = r.modes.multiplicative.includes(component)
  return {
    mult,
    format: mult ? (v: number) => `${v > 0 ? '+' : ''}${Number((v * 100).toFixed(Math.abs(v) < 0.1 ? 1 : 0))}%` : (v: number) => `${v > 0 ? '+' : ''}${Number(v.toFixed(Math.abs(v) < 10 ? 1 : 0))}`,
    title: mult ? '% of trend' : 'points',
  }
}

export function Decomposition({ result: r }: { result: FitResult }) {
  const c = r.config
  const country = r.holidayNames.filter((h) => !NFL_EVENTS.has(h))
  return (
    <section className="decomposition">
      <h2>Decomposing the NFL cycle</h2>
      <p className="muted">
        The forecast is the sum of these blocks{c.seasonalityMode === 'multiplicative' ? ' (the seasonal blocks are percentages of the trend in multiplicative mode)' : ''}. Each chart shows one of them on its own.
      </p>
      <div className="decomp-grid">
        <Panel title="Trend" comp="trend" caption={DECOMP.trend}>
          <TrendChart r={r} />
        </Panel>
        <Panel title="Yearly pattern" comp="yearly" caption={DECOMP.yearly} off={!c.yearly.on && 'Yearly seasonality is off.'}>
          {c.yearly.on && <YearlyChart r={r} />}
        </Panel>
        <Panel title={c.weekly.conditional ? 'Weekly pattern per season phase' : 'Weekly pattern'} comp="weekly" caption={DECOMP.weekly} off={!c.weekly.on && 'Weekly seasonality is off.'}>
          {c.weekly.on && <WeeklyChart r={r} />}
        </Panel>
        <Panel title="Season regressor" comp="regressor" caption={DECOMP.regressor} off={!c.regressor.on && 'The season regressor is off.'}>
          {c.regressor.on && <RegressorChart r={r} />}
        </Panel>
        {c.superBowl.on && (
          <Panel title="Super Bowl effect" comp="events" caption={DECOMP.superbowl}>
            <EventChart r={r} name="superbowl" />
          </Panel>
        )}
        {c.draft.on && (
          <Panel title="NFL Draft effect" comp="events" caption={DECOMP.nfl_draft}>
            <EventChart r={r} name="nfl_draft" />
          </Panel>
        )}
        {c.countryHolidays && (
          <Panel title={`Public holidays (${c.countryHolidays})`} comp="holidays" caption={DECOMP.country}>
            <CountryChart r={r} names={country} />
          </Panel>
        )}
      </div>
    </section>
  )
}

function Panel({ title, comp, caption, off, children }: { title: string; comp: string; caption: string; off?: string | false; children?: ReactNode }) {
  return (
    <div className={'decomp card' + (off ? ' is-off' : '')}>
      <h3>
        <span className={`swatch comp-${comp}`} /> {title}
      </h3>
      {off ? <p className="muted off-note">{off}</p> : children}
      <p className="caption muted">{caption}</p>
    </div>
  )
}

/** Window rows: validation window or forecast horizon. */
const windowLabel = (r: FitResult) => (r.config.validation ? 'validation window' : 'forecast horizon')

function TrendChart({ r }: { r: FitResult }) {
  const maxDelta = Math.max(1e-9, ...r.changepoints.map((cp) => Math.abs(cp.delta)))
  return (
    <LineChart
      days={r.day}
      series={[
        { ys: r.trend, className: 'stroke-trend', to: r.nTrain },
        { ys: r.trend, className: 'stroke-trend', from: r.nTrain - 1, dashed: true },
      ]}
      format={(v) => String(Number(v.toFixed(1)))}
      yTitle="points"
      zero={false}
      marker={{ day: r.day[r.nTrain] }}
      overlay={(x, box) => (
        <g className="cp-ticks">
          {r.changepoints.map((cp) => {
            const h = 3 + 14 * (Math.abs(cp.delta) / maxDelta)
            const yb = box.height - box.bottom
            return (
              <line key={cp.ds} className={cp.delta >= 0 ? 'up' : 'down'} x1={x(toDay(cp.ds))} x2={x(toDay(cp.ds))} y1={yb} y2={yb - h}>
                <title>
                  Changepoint {cp.ds}: slope change {cp.delta >= 0 ? '+' : ''}
                  {cp.delta.toFixed(3)}
                </title>
              </line>
            )
          })}
        </g>
      )}
    />
  )
}

function YearlyChart({ r }: { r: FitResult }) {
  // One calendar year of the yearly component: the first full year of the data.
  const start = r.day.findIndex((d) => new Date(d * 86_400_000).getUTCMonth() === 0 && new Date(d * 86_400_000).getUTCDate() === 1)
  const days = r.day.slice(start, start + 365)
  const ys = r.components.yearly.slice(start, start + 365)
  const year = new Date(days[0] * 86_400_000).getUTCFullYear()
  const ticks = Array.from({ length: 12 }, (_, m) => ({ day: Date.UTC(year, m, 15) / 86_400_000, label: monthName(m) }))
  const f = formatter(r, 'yearly')
  return <LineChart days={days} series={[{ ys, className: 'stroke-yearly' }]} format={f.format} yTitle={f.title} xTicks={ticks} />
}

const WEEKLY_LABEL: Record<string, (r: FitResult) => string> = {
  weekly: () => 'All days',
  weekly_on_season: (r) => (r.config.weekly.postseason ? 'Regular season' : 'In season'),
  weekly_pre_season: () => 'Preseason',
  weekly_post_season: () => 'Postseason',
  weekly_off_season: () => 'Off-season',
}
const WEEKLY_CLASS: Record<string, string> = {
  weekly: 'fill-weekly',
  weekly_on_season: 'fill-weekly',
  weekly_pre_season: 'fill-yearly',
  weekly_post_season: 'fill-events',
  weekly_off_season: 'fill-muted',
}

function WeeklyChart({ r }: { r: FitResult }) {
  // Average each weekly component per weekday over the training days where it applies (its condition).
  const weekly = seasonalitiesOf(r.config).filter((s) => s.period === 7)
  const groups: BarGroup[] = weekly.map((s) => {
    const sum = new Array(7).fill(0)
    const count = new Array(7).fill(0)
    const ys = r.components[s.name]
    for (let i = 0; i < r.nTrain; i++) {
      if (s.condition && !s.condition(phaseOf(r.day[i]))) continue
      const w = weekdayOf(r.day[i])
      sum[w] += ys[i]
      count[w]++
    }
    return { name: WEEKLY_LABEL[s.name]?.(r) ?? s.name, values: sum.map((v, w) => (count[w] ? v / count[w] : NaN)), className: WEEKLY_CLASS[s.name] ?? 'fill-weekly' }
  })
  const f = formatter(r, weekly[0]?.name ?? 'weekly')
  return (
    <>
      <BarChart categories={WEEKDAYS} groups={groups} format={f.format} yTitle={f.title} />
      {groups.length > 1 && <Legend groups={groups} />}
    </>
  )
}

function Legend({ groups }: { groups: BarGroup[] }) {
  return (
    <div className="mini-legend">
      {groups.map((g) => (
        <span key={g.name}>
          <span className={'swatch ' + g.className} /> {g.name}
        </span>
      ))}
    </div>
  )
}

function RegressorChart({ r }: { r: FitResult }) {
  const n = r.day.length
  const from = Math.max(0, n - 730)
  const f = formatter(r, REGRESSOR)
  const coef = regressorCoefficient(r)
  return (
    <>
      <LineChart days={r.day.slice(from)} series={[{ ys: r.components[REGRESSOR].slice(from), className: 'stroke-regressor' }]} format={f.format} yTitle={f.title} />
      {coef !== undefined && (
        <p className="stat">
          Coefficient: <b>{f.format(coef)}</b> per unit of the regressor (a regular-season day = 1).
        </p>
      )}
    </>
  )
}

const EVENT_PAD = 5

function EventChart({ r, name }: { r: FitResult; name: 'superbowl' | 'nfl_draft' }) {
  const cfg = name === 'superbowl' ? r.config.superBowl : r.config.draft
  const start = r.day[r.nTrain]
  const end = r.day[r.day.length - 1]
  const season = SEASONS.find((s) => {
    const d = toDay(name === 'superbowl' ? s.superBowl : s.draft)
    return d >= start && d <= end
  })
  const label = name === 'superbowl' ? 'Super Bowl' : 'NFL Draft'
  if (!season) {
    return (
      <p className="muted off-note">
        No {label} falls inside the current {windowLabel(r)} ({r.config.periods} days). Increase the {r.config.validation ? 'validation' : 'forecast'} days to reach {name === 'superbowl' ? 'February' : 'late April'}.
      </p>
    )
  }
  const day = toDay(name === 'superbowl' ? season.superBowl : season.draft)
  const offsets = Array.from({ length: cfg.lower + cfg.upper + 1 + 2 * EVENT_PAD }, (_, k) => k - cfg.lower - EVENT_PAD)
  const ys = r.components[name]
  const values = offsets.map((o) => {
    const i = r.day.indexOf(day + o)
    return i < 0 ? NaN : ys[i]
  })
  const f = formatter(r, name)
  return (
    <>
      <p className="stat">
        Days around {name === 'superbowl' ? season.superBowlName : label} ({formatDay(day)})
      </p>
      <BarChart
        categories={offsets.map((o) => (o === 0 ? 'day' : `${o > 0 ? '+' : ''}${o}`))}
        titles={offsets.map((o) => `${formatDayShort(day + o)} (${o === 0 ? label : `${o > 0 ? '+' : ''}${o} days`})`)}
        groups={[{ name: label, values, className: 'fill-events' }]}
        format={f.format}
        yTitle={f.title}
        highlight={offsets.indexOf(0)}
      />
    </>
  )
}

function CountryChart({ r, names }: { r: FitResult; names: string[] }) {
  const rows: { day: number; effect: number; names: string[] }[] = []
  for (let i = r.nTrain; i < r.day.length; i++) {
    const active = names.filter((h) => r.components[h]?.[i])
    if (active.length) rows.push({ day: r.day[i], effect: active.reduce((s, h) => s + r.components[h][i], 0), names: active })
  }
  if (!rows.length) return <p className="muted off-note">No public holiday falls inside the current {windowLabel(r)}.</p>
  const f = formatter(r, 'holidays')
  return (
    <BarChart
      categories={rows.map((x) => formatDayShort(x.day))}
      titles={rows.map((x) => `${formatDay(x.day)}: ${x.names.join(', ')}`)}
      groups={[{ name: 'Effect', values: rows.map((x) => x.effect), className: 'fill-holidays' }]}
      format={f.format}
      yTitle={f.title}
    />
  )
}
