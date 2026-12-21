import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { COUNTRY_NAMES } from '../../content/countries'
import { term } from '../../content/glossary'
import { countryHolidayEffects, type HolidayEffect } from '../../sim/inspect'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import { COUNTRIES, type Country, type FitResult } from '../../sim/types'
import { BarChart, LineChart } from '../charts/MiniCharts'
import { formatDay, formatDayShort } from '../charts/scale'
import { Help, Slider } from '../controls'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'
import { useSweep } from './useSweep'

/** The same model without country holidays: what the holidays are measured against. */
const BASE = setupById('setup-4-events')!.config
const TEXT = BLOCKS.holidays.captions
/** Days shown on each side of the holiday in the calendar chart. */
const SPAN = 21

const points = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`

export function HolidaysPlayground() {
  const [country, setCountry] = useState<Country | null>('US')
  const [priorScale, setPriorScale] = useState(BASE.holidaysPriorScale)
  const [picked, setPicked] = useState<string>()
  const config = useMemo(() => ({ ...BASE, countryHolidays: country, holidaysPriorScale: priorScale }), [country, priorScale])
  const { result: r, pending, error } = useFit(config)
  // Without holidays, at the same prior scale (it also shrinks the NFL events), so the difference is the holidays alone.
  const withoutConfig = useMemo(() => ({ ...BASE, holidaysPriorScale: priorScale }), [priorScale])
  const { result: without } = useFit(withoutConfig)
  const sweep = useSweep(useMemo(() => [withoutConfig, ...COUNTRIES.map((c) => ({ ...withoutConfig, countryHolidays: c }))], [withoutConfig]))

  const effects = useMemo(() => (r ? countryHolidayEffects(r) : []), [r])
  const biggest = effects.length ? effects.reduce((a, b) => (Math.abs(b.effect) > Math.abs(a.effect) ? b : a)) : undefined
  const shown = effects.find((e) => e.name === picked) ?? biggest
  const delta = (a?: number, b?: number) => (a !== undefined && b !== undefined && country ? a - b : undefined)

  const controls = (
    <>
      <div className="ctl">
        <div className="ctl-row">
          <label className="ctl-label" htmlFor="pg-country">
            Public holidays
          </label>
          <Help>Adds the public holidays of one country (Prophet's built-in calendars), each with its own effect.</Help>
        </div>
        <select id="pg-country" value={country ?? ''} onChange={(e) => setCountry((e.target.value || null) as Country | null)}>
          <option value="">None</option>
          {COUNTRIES.map((k) => (
            <option key={k} value={k}>
              {COUNTRY_NAMES[k]}
            </option>
          ))}
        </select>
      </div>
      <Slider label="Holidays prior scale" value={priorScale} min={0.01} max={10} log format={(v) => (v < 1 ? v.toPrecision(2) : v.toFixed(1))} onChange={setPriorScale} help={term('priorScale')} />
      <p className="muted small">The prior scale applies to the Super Bowl and the Draft too: Prophet has one prior scale for all holidays and events.</p>
    </>
  )

  return (
    <Playground
      id="holidays"
      python={prophetSnippet(config, 'holidays')}
      controls={controls}
      result={r}
      pending={pending}
      error={error}
      readouts={
        r && (
          <>
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={delta(r.metrics.mae, without?.metrics.mae)} sub="vs. no holidays" help={term('mae')} />
            <Readout label="Event-days MAE" value={r.metrics.eventMae?.toFixed(2) ?? '–'} delta={delta(r.metrics.eventMae, without?.metrics.eventMae)} sub="vs. no holidays" help={term('eventMae')} />
            <Readout label="Holidays fitted" value={String(effects.length)} sub={country ? `one effect each, ${COUNTRY_NAMES[country]}` : 'pick a country'} />
            <Readout label="Biggest effect" value={biggest ? points(biggest.effect) : '–'} sub={biggest ? `${biggest.name} (points)` : ''} />
          </>
        )
      }
    >
      {r && (
        <div className="chart-grid">
          <ChartPanel title={<><span className="swatch comp-holidays" /> Fitted effect per holiday</>} caption={TEXT.effects} wide>
            {effects.length ? (
              <HolidayBars effects={effects} selected={shown?.name} onSelect={setPicked} />
            ) : (
              <p className="muted off-note">No holidays in the model. Pick a country on the left.</p>
            )}
          </ChartPanel>
          <ChartPanel title={shown ? `${shown.name} in the validation year` : 'A holiday in the validation year'} caption={TEXT.calendar} wide>
            {shown ? <CalendarChart r={r} without={without} holiday={shown} /> : <p className="muted off-note">Pick a country to see one of its holidays here.</p>}
          </ChartPanel>
          <ChartPanel title="Change in validation MAE by country" caption={TEXT.countries} wide>
            <CountryChart results={sweep} current={country} />
          </ChartPanel>
        </div>
      )}
    </Playground>
  )
}

/** Horizontal bars around zero, one row per holiday; a row selects that holiday for the calendar chart. */
function HolidayBars({ effects, selected, onSelect }: { effects: HolidayEffect[]; selected?: string; onSelect: (name: string) => void }) {
  const lo = Math.min(0, ...effects.map((e) => e.effect))
  const hi = Math.max(0, ...effects.map((e) => e.effect))
  const span = hi - lo || 1
  const pct = (v: number) => ((v - lo) / span) * 100
  return (
    <div className="hol-bars" role="list">
      {effects.map((e) => (
        <button key={e.name} role="listitem" className={'hol-row' + (e.name === selected ? ' active' : '')} onClick={() => onSelect(e.name)} aria-pressed={e.name === selected}>
          <span className="hol-name" title={e.name}>{e.name}</span>
          <span className="hol-track">
            <span className="hol-zero" style={{ left: `${pct(0)}%` }} />
            <span className="hol-bar fill-holidays" style={{ left: `${pct(Math.min(0, e.effect))}%`, width: `${Math.max(0.5, (Math.abs(e.effect) / span) * 100)}%` }} />
          </span>
          <span className="hol-value">{points(e.effect)}</span>
        </button>
      ))}
    </div>
  )
}

function CalendarChart({ r, without, holiday }: { r: FitResult; without?: FitResult; holiday: HolidayEffect }) {
  const first = r.day[r.nTrain]
  const day = holiday.days.find((d) => d >= first)
  if (day === undefined) return <p className="muted off-note">{holiday.name} doesn’t fall inside the validation year.</p>
  const i0 = Math.max(r.nTrain, r.day.indexOf(day - SPAN))
  const end = r.day.indexOf(day + SPAN)
  const i1 = end < 0 ? r.day.length : end + 1
  const dayRange = r.day.slice(i0, i1)
  const actual = r.y.slice(i0, i1)
  return (
    <>
      <LineChart
        days={dayRange}
        series={[{ ys: r.yhat.slice(i0, i1), className: 'stroke-forecast' }, ...(without ? [{ ys: without.yhat.slice(i0, i1), className: 'stroke-faint' }] : []), { ys: actual, className: 'stroke-none' }]}
        format={(v) => v.toFixed(1)}
        yTitle="points"
        height={260}
        marker={{ day, label: holiday.name }}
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
          <span className="swatch key-forecast" /> Prediction with holidays
        </span>
        <span>
          <span className="swatch key-faint" /> Without holidays
        </span>
        <span className="muted">{formatDay(day)}</span>
      </div>
    </>
  )
}

/** Each country's validation MAE minus the MAE without holidays (all at the current prior scale). */
function CountryChart({ results, current }: { results: (FitResult | undefined)[]; current: Country | null }) {
  const [none, ...byCountry] = results
  const done = results.filter(Boolean).length
  if (!none || byCountry.some((x) => !x))
    return (
      <p className="muted off-note">
        <span className="spinner inline" /> Fitting {results.length} models ({done} done)…
      </p>
    )
  return (
    <BarChart
      categories={[...COUNTRIES]}
      titles={COUNTRIES.map((c) => COUNTRY_NAMES[c])}
      groups={[{ name: 'MAE change', values: byCountry.map((x) => x!.metrics.mae! - none.metrics.mae!), className: 'fill-holidays' }]}
      format={signed}
      yTitle="MAE change"
      highlight={current ? COUNTRIES.indexOf(current) : undefined}
    />
  )
}
