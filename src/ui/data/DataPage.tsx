// The data explorer (#/data): the NFL search-interest series before any model. Port of the original app's
// trends_explorer.py: date filter, summary numbers, the series with NFL phases and events, year over year, the table
// with CSV export, and the description. In presenter mode a short tour sets the views one by one.
import { useEffect, useMemo, useState } from 'react'
import { DATA_INTRO, DATA_TABS, DATA_TEXT, DATA_TOUR } from '../../content/data'
import { fromDay, loadNflTrends, toDay } from '../../sim/data'
import { dataSnippet } from '../../sim/python'
import { eventsBetween, resample, summarize, weekdayOf, yearOverYear, type Resolution } from '../../sim/explore'
import { formatDay } from '../charts/scale'
import { Check, Segmented } from '../controls'
import { usePresenting } from '../present/context'
import { PresenterBar } from '../present/PresenterBar'
import { PythonPanel } from '../python/PythonPanel'
import { PYTHON_TEXT } from '../../content/python'
import { About, DataTable } from './DataTable'
import { SeriesChart } from './SeriesChart'
import { YoyView } from './YoyView'
import '../model/model.css'
import './data.css'
import { useStageHeight } from '../present/stage'

type Tab = (typeof DATA_TABS)[number][0]

/** Everything the page shows; view settings only, nothing is fitted here. */
interface View {
  tab: Tab
  from: number
  to: number
  res: Resolution
  phases: boolean
  events: boolean
  yoyRes: 'weekly' | 'monthly'
  highlight: string[]
}

const series = loadNflTrends()
const FIRST = series.day[0]
const LAST = series.day[series.day.length - 1]
const LAST_TWO_SEASONS = ['2022/23', '2023/24']

const DEFAULT_VIEW: View = { tab: 'series', from: FIRST, to: LAST, res: 'daily', phases: false, events: false, yoyRes: 'weekly', highlight: LAST_TWO_SEASONS }

const RANGES = [
  ['All 15 years', FIRST, LAST],
  ['Last 3 years', toDay('2022-01-01'), LAST],
  ['NFL year 2023/24', toDay('2023-05-01'), toDay('2024-04-30')],
] as const

/** The view of each tour step (texts in src/content/data.ts, same ids). */
const TOUR_VIEWS: Record<string, Partial<View>> = {
  series: { tab: 'series', from: FIRST, to: LAST, res: 'daily', phases: false, events: false },
  phases: { tab: 'series', from: toDay('2021-05-01'), to: LAST, res: 'daily', phases: true, events: false },
  events: { tab: 'series', from: toDay('2021-05-01'), to: LAST, res: 'daily', phases: true, events: true },
  week: { tab: 'series', from: toDay('2023-07-01'), to: toDay('2024-03-15'), res: 'daily', phases: true, events: true },
  yoy: { tab: 'yoy', yoyRes: 'weekly', highlight: LAST_TWO_SEASONS },
  level: { tab: 'yoy', yoyRes: 'weekly', highlight: LAST_TWO_SEASONS },
  blocks: { tab: 'series', from: FIRST, to: LAST, res: 'daily', phases: true, events: true },
}

export function DataPage() {
  // The series sits below the data tabs and its controls, hence the larger reserve.
  const chartHeight = useStageHeight(420, 160)
  const [view, setView] = useState<View>(DEFAULT_VIEW)
  const set = (patch: Partial<View>) => setView((v) => ({ ...v, ...patch }))
  const presenting = usePresenting()
  const [step, setStep] = useState(-1)
  const tourStep = DATA_TOUR.steps[step]

  const goStep = (k: number) => {
    const s = DATA_TOUR.steps[k]
    if (!s) return
    setStep(k)
    set(TOUR_VIEWS[s.id])
  }
  // The level chart sits below the year-over-year chart: bring it into view on its step.
  useEffect(() => {
    if (tourStep?.id === 'level') document.getElementById('level-chart')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    else if (tourStep) window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [tourStep])

  const { from, to } = view
  const summary = useMemo(() => summarize(series, from, to), [from, to])
  const points = useMemo(() => resample(series, from, to, view.res), [from, to, view.res])
  const yoy = useMemo(() => yearOverYear(series, view.yoyRes), [view.yoyRes])

  return (
    <>
      {presenting && (
        <PresenterBar
          index={step}
          count={DATA_TOUR.steps.length}
          tour={DATA_TOUR.name}
          title={tourStep?.title}
          say={tourStep ? tourStep.say : DATA_TOUR.start}
          lookAt={tourStep?.lookAt}
          go={goStep}
        />
      )}
      <div className="data-page">
        <details className="intro card" open>
          <summary>
            <span className="section-title">The data</span>
          </summary>
          <p>{DATA_INTRO.lead}</p>
          <p className="section-title">Try this</p>
          <ol>
            {DATA_INTRO.tryThis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </details>

        <section className="card range-bar" aria-label="Date range">
          <span className="section-title">Date range</span>
          <span className="date-range">
            <input type="date" value={fromDay(from)} min={fromDay(FIRST)} max={fromDay(to)} onChange={(e) => e.target.value && set({ from: Math.max(FIRST, toDay(e.target.value)) })} />
            –
            <input type="date" value={fromDay(to)} min={fromDay(from)} max={fromDay(LAST)} onChange={(e) => e.target.value && set({ to: Math.min(LAST, toDay(e.target.value)) })} />
          </span>
          <div className="range-presets">
            {RANGES.map(([label, a, b]) => (
              <button key={label} className={'btn small' + (from === a && to === b ? ' active' : '')} onClick={() => set({ from: a, to: b })}>
                {label}
              </button>
            ))}
          </div>
        </section>

        <div className="metrics">
          <Card label="Days in range" value={summary ? summary.days.toLocaleString('en-US') : '–'} sub={`${formatDay(from)} → ${formatDay(to)}`} />
          <Card label="Average interest" value={summary ? summary.mean.toFixed(1) : '–'} sub="on the 0–100 scale" />
          <Card label="Peak interest" value={summary ? summary.peak.toFixed(0) : '–'} sub={summary?.peak === 100 ? 'the busiest day of all 15 years' : 'highest day in the range'} />
          <Card label="Peak date" value={summary ? formatDay(summary.peakDay) : '–'} sub={summary ? peakNote(summary.peakDay) : undefined} />
        </div>

        <section className="card data-card">
          <nav className="data-tabs" role="tablist" aria-label="Views">
            {DATA_TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view.tab === id} className={'tab' + (view.tab === id ? ' active' : '')} onClick={() => set({ tab: id })}>
                {label}
              </button>
            ))}
          </nav>

          {view.tab === 'series' && (
            <>
              <div className="data-controls">
                <Segmented
                  label="Resolution"
                  value={view.res}
                  options={[
                    ['daily', 'Daily'],
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                  ]}
                  onChange={(res) => set({ res })}
                  help={DATA_TEXT.resolution}
                />
                <Check label="NFL phases" checked={view.phases} onChange={(phases) => set({ phases })} help={DATA_TEXT.phases} />
                <Check label="Super Bowl & Draft" checked={view.events} onChange={(events) => set({ events })} help={DATA_TEXT.events} />
                {(from !== FIRST || to !== LAST) && (
                  <button className="btn small" onClick={() => set({ from: FIRST, to: LAST })}>
                    Show all 15 years
                  </button>
                )}
              </div>
              {points.day.length ? (
                <SeriesChart points={points} res={view.res} from={from} to={to} phases={view.phases} events={view.events} height={chartHeight} onZoom={(a, b) => set({ from: a, to: b })} />
              ) : (
                <p className="muted pad">No data in this range.</p>
              )}
              <div className="chart-foot">
                <span className="key">
                  <span className="key-line data" /> Search interest
                </span>
                {view.phases && (
                  <>
                    <span className="key">
                      <span className="swatch key-pre" /> Preseason
                    </span>
                    <span className="key">
                      <span className="swatch key-regular" /> Regular season
                    </span>
                    <span className="key">
                      <span className="swatch key-post" /> Postseason
                    </span>
                  </>
                )}
                {view.events && (
                  <span className="key">
                    <span className="key-line event" /> Super Bowl (SB) / Draft
                  </span>
                )}
              </div>
              <p className="caption muted">{DATA_TEXT.seriesCaption}</p>
            </>
          )}

          {view.tab === 'yoy' && (
            <>
              <div className="data-controls">
                <Segmented
                  label="Resolution"
                  value={view.yoyRes}
                  options={[
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                  ]}
                  onChange={(yoyRes) => set({ yoyRes })}
                  help={DATA_TEXT.resolution}
                />
              </div>
              <YoyView yoy={yoy} highlight={view.highlight} setHighlight={(highlight) => set({ highlight })} />
            </>
          )}

          {view.tab === 'table' && <DataTable series={series} from={from} to={to} />}
          {view.tab === 'about' && <About />}
        </section>

        {(view.tab === 'series' || view.tab === 'yoy') && (
          <PythonPanel
            snippet={dataSnippet({ ...view, tab: view.tab, from: fromDay(from), to: fromDay(to) })}
            title="NFL search interest"
            what="The data page's current view with pandas and matplotlib."
            note={PYTHON_TEXT.data}
            file={`nfl_${view.tab}`}
          />
        )}
      </div>
    </>
  )
}

/** "Monday, the day after Super Bowl LVIII": the weekday, and the event if the peak is on or right after one. */
function peakNote(day: number): string {
  const sb = eventsBetween(day - 1, day).find((e) => e.kind === 'superBowl')
  const ev = eventsBetween(day, day)[0]
  const name = (label: string) => label.replace(/ \(\d+\)$/, '')
  return weekdayOf(day) + (ev ? `, ${name(ev.label)}` : sb ? `, the day after ${name(sb.label)}` : '')
}

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="metric card">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub muted">{sub}</div>}
    </div>
  )
}
