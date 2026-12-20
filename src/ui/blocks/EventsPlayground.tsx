import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { term } from '../../content/glossary'
import { toDay } from '../../sim/data'
import { eventEffects } from '../../sim/inspect'
import { SEASONS } from '../../sim/nfl/calendar'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import type { FitResult } from '../../sim/types'
import { BarChart, LineChart } from '../charts/MiniCharts'
import { formatDay, formatDayShort } from '../charts/scale'
import { Segmented, Slider } from '../controls'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'

const BASE = setupById('setup-4-events')!.config
/** The same model without the events, to show what they add. */
const NO_EVENTS = setupById('setup-3-weekly')!.config
const TEXT = BLOCKS.events.captions
/** Days shown on each side of the event in the calendar chart. */
const SPAN = 21

type EventKey = 'superBowl' | 'draft'
const EVENT = {
  superBowl: { name: 'superbowl', label: 'Super Bowl', max: 14, date: (s: (typeof SEASONS)[number]) => s.superBowl },
  draft: { name: 'nfl_draft', label: 'NFL Draft', max: 7, date: (s: (typeof SEASONS)[number]) => s.draft },
} as const

const points = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
const days = (v: number) => `${v} day${v === 1 ? '' : 's'}`

export function EventsPlayground() {
  const [event, setEvent] = useState<EventKey>('superBowl')
  const [windows, setWindows] = useState({ superBowl: { lower: BASE.superBowl.lower, upper: BASE.superBowl.upper }, draft: { lower: BASE.draft.lower, upper: BASE.draft.upper } })
  const [priorScale, setPriorScale] = useState(BASE.holidaysPriorScale)
  const config = useMemo(
    () => ({ ...BASE, superBowl: { on: true, ...windows.superBowl }, draft: { on: true, ...windows.draft }, holidaysPriorScale: priorScale }),
    [windows, priorScale],
  )
  const { result: r, pending, error } = useFit(config)
  const { result: without } = useFit(NO_EVENTS)
  const ev = EVENT[event]
  const w = windows[event]
  const setW = (patch: Partial<typeof w>) => setWindows({ ...windows, [event]: { ...w, ...patch } })

  const controls = (
    <>
      <Segmented
        label="Event"
        value={event}
        options={[
          ['superBowl', 'Super Bowl'],
          ['draft', 'NFL Draft'],
        ]}
        onChange={setEvent}
      />
      <Slider label="Days before" value={w.lower} min={0} max={ev.max} format={days} onChange={(lower) => setW({ lower })} help={term('holidayWindow')} />
      <Slider label="Days after" value={w.upper} min={0} max={ev.max} format={days} onChange={(upper) => setW({ upper })} />
      <Slider label="Holidays prior scale" value={priorScale} min={0.01} max={10} log format={(v) => (v < 1 ? v.toPrecision(2) : v.toFixed(1))} onChange={setPriorScale} help={term('priorScale')} />
      <p className="muted small">Both events stay in the model; the window sliders change the one you picked. The prior scale applies to both.</p>
    </>
  )

  const effects = r ? eventEffects(r, ev.name) : []
  const peak = effects.length ? effects.reduce((a, b) => (b.effect > a.effect ? b : a)) : undefined
  const unitLabel = r?.config.seasonalityMode === 'multiplicative' ? '% of trend' : 'points'

  return (
    <Playground
      id="events"
      python={prophetSnippet(config, 'events')}
      controls={controls}
      result={r}
      pending={pending}
      error={error}
      readouts={
        r && (
          <>
            <Readout
              label="Event-days MAE"
              value={r.metrics.eventMae?.toFixed(2) ?? '–'}
              delta={without?.metrics.eventMae !== undefined && r.metrics.eventMae !== undefined ? r.metrics.eventMae - without.metrics.eventMae : undefined}
              sub="vs. no events (setup 3)"
              help={term('eventMae')}
            />
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={without ? r.metrics.mae! - without.metrics.mae! : undefined} sub="vs. no events (setup 3)" help={term('mae')} />
            <Readout label={`${ev.label} effects`} value={String(effects.length)} sub={`one per day: ${w.lower} before, the day, ${w.upper} after`} />
            <Readout label="Biggest effect" value={peak ? points(peak.effect) : '–'} sub={peak ? `${peak.offset === 0 ? 'on the day itself' : `${Math.abs(peak.offset)} day${Math.abs(peak.offset) === 1 ? '' : 's'} ${peak.offset < 0 ? 'before' : 'after'}`} (${unitLabel})` : ''} />
          </>
        )
      }
    >
      {r && (
        <div className="chart-grid">
          <ChartPanel title={<><span className="swatch comp-events" /> {ev.label} in the validation year</>} caption={TEXT.calendar} wide>
            <CalendarChart r={r} without={without} event={event} />
          </ChartPanel>
          <ChartPanel title={`Fitted ${ev.label} effect per day`} caption={TEXT.effects} wide>
            <BarChart
              categories={effects.map((e) => (e.offset === 0 ? 'day' : `${e.offset > 0 ? '+' : ''}${e.offset}`))}
              titles={effects.map((e) => (e.offset === 0 ? `${ev.label} day` : `${Math.abs(e.offset)} day${Math.abs(e.offset) === 1 ? '' : 's'} ${e.offset < 0 ? 'before' : 'after'}`))}
              groups={[{ name: 'Effect', values: effects.map((e) => e.effect), className: 'fill-events' }]}
              format={points}
              yTitle={unitLabel}
              highlight={effects.findIndex((e) => e.offset === 0)}
            />
          </ChartPanel>
        </div>
      )}
    </Playground>
  )
}

function CalendarChart({ r, without, event }: { r: FitResult; without?: FitResult; event: EventKey }) {
  const ev = EVENT[event]
  const w = r.config[event]
  const first = r.day[r.nTrain]
  const last = r.day[r.day.length - 1]
  const season = SEASONS.find((s) => {
    const d = toDay(ev.date(s))
    return d >= first && d <= last
  })
  if (!season) return <p className="muted off-note">No {ev.label} falls inside the validation year.</p>
  const day = toDay(ev.date(season))
  const i0 = Math.max(r.nTrain, r.day.indexOf(day - SPAN))
  const i1 = Math.min(r.day.length, r.day.indexOf(day + SPAN) + 1)
  const dayRange = r.day.slice(i0, i1)
  const actual = r.y.slice(i0, i1)
  const name = event === 'superBowl' ? season.superBowlName : ev.label
  return (
    <>
      <LineChart
        days={dayRange}
        series={[{ ys: r.yhat.slice(i0, i1), className: 'stroke-forecast' }, ...(without ? [{ ys: without.yhat.slice(i0, i1), className: 'stroke-faint' }] : []), { ys: actual, className: 'stroke-none' }]}
        format={(v) => v.toFixed(1)}
        yTitle="points"
        height={280}
        marker={{ day, label: name }}
        underlay={(x, box) => (
          <rect className="window-shade" x={x(day - w.lower - 0.5)} y={box.top} width={Math.max(0, x(day + w.upper + 0.5) - x(day - w.lower - 0.5))} height={box.height - box.top - box.bottom} />
        )}
        overlay={(x, _box, y) => (
          <g>
            {dayRange.map((d, i) =>
              Number.isFinite(actual[i]) ? (
                <circle key={d} className="truth-dot" cx={x(d)} cy={y(actual[i])} r={2.8}>
                  <title>
                    {formatDayShort(d)}: actual {actual[i]}
                  </title>
                </circle>
              ) : null,
            )}
          </g>
        )}
      />
      <div className="mini-legend">
        <span>
          <span className="swatch key-truth" /> Actual
        </span>
        <span>
          <span className="swatch key-forecast" /> Prediction with events
        </span>
        <span>
          <span className="swatch key-faint" /> Without events
        </span>
        <span>
          <span className="swatch key-window" /> Window ({formatDay(day - w.lower)} – {formatDay(day + w.upper)})
        </span>
      </div>
    </>
  )
}
