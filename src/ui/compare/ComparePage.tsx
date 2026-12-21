import { useEffect, useState, type ReactNode } from 'react'
import { COMPARE_CAPTIONS, COMPARE_INTRO, COMPARE_PRESENT_START, COMPARE_TAKEAWAY, DEFAULT_PAIR, type Pair, PAIRS, SETTING_LABEL, settingActive, settingValue } from '../../content/compare'
import { term } from '../../content/glossary'
import { DEFAULT_CONFIG } from '../../sim/config'
import { changedPaths, matchSetup, SETUPS, setupById } from '../../sim/setups'
import type { FitResult, ProphetConfig } from '../../sim/types'
import { BarChart, LineChart, type BarGroup } from '../charts/MiniCharts'
import { areaPath, bisect, formatDay } from '../charts/scale'
import { Help } from '../controls'
import { usePresenting } from '../present/context'
import { PresenterBar, PresenterStat } from '../present/PresenterBar'
import { describeConfig } from '../model/experiments'
import { SettingsPanel, type Level } from '../model/SettingsPanel'
import { isConfig, loadModelConfig, openInModel, useFit, useStored } from '../model/state'
import { CompareChart } from './CompareChart'
import { aligned, BLOCKS, contribution, daysBetter, errorGap, forecastGap, meanAbs, peak, weekdayProfile, type Block } from './derive'
import '../model/model.css'
import './compare.css'
import { prophetSnippet } from '../../sim/python'
import { PythonPanel } from '../python/PythonPanel'
import { useStageHeight } from '../present/stage'

type Side = 'a' | 'b'
interface Configs {
  a: ProphetConfig
  b: ProphetConfig
}

const configsOf = (aId: string, bId: string): Configs => ({ a: structuredClone(setupById(aId)!.config), b: structuredClone(setupById(bId)!.config) })
/** A suggested pair's configs: B may add settings (bPatch) on top of its setup. */
const pairConfigs = (p: Pair): Configs => ({ a: structuredClone(setupById(p.a)!.config), b: { ...structuredClone(setupById(p.b)!.config), ...p.bPatch } })
/** How a pair names its sides, e.g. "4" and "4 + US holidays". */
const sideName = (p: Pair, side: Side) => (side === 'a' ? String(setupById(p.a)!.n) : `${setupById(p.b)!.n}${p.bSuffix ? ` ${p.bSuffix}` : ''}`)
const isConfigs = (v: unknown) => !!v && typeof v === 'object' && isConfig((v as Configs).a) && isConfig((v as Configs).b)

/** Deep link #/compare/4-vs-6: setup 4 as A, setup 6 as B. */
function parsePairParam(param?: string): Configs | undefined {
  const m = /^(\d+)-vs-(\d+)$/.exec(param ?? '')
  const a = m && SETUPS.find((s) => s.n === Number(m[1]))
  const b = m && SETUPS.find((s) => s.n === Number(m[2]))
  return a && b ? configsOf(a.id, b.id) : undefined
}

/** Display window: a view setting only, never part of the fit. */
type View = { kind: 'window' | '3y' | 'full' } | { kind: 'custom'; from: number; to: number }
const VIEWS = [
  ['window', 'Validation window'],
  ['3y', 'Last 3 years'],
  ['full', 'Full history'],
] as const
const LEAD_IN_DAYS = 90

function viewRange(view: View, r: FitResult): [number, number] {
  const first = r.day[0]
  const last = r.day[r.day.length - 1]
  if (view.kind === 'custom') return [Math.max(first, view.from), Math.min(last, view.to)]
  if (view.kind === 'window') return [Math.max(first, r.day[r.nTrain] - LEAD_IN_DAYS), last]
  if (view.kind === '3y') return [Math.max(first, last - 3 * 365), last]
  return [first, last]
}

export function ComparePage({ param }: { param?: string }) {
  const [configs, setConfigs] = useStored<Configs>('prophet-explorer:compare', pairConfigs(DEFAULT_PAIR), isConfigs)
  const [level, setLevel] = useStored<Level>('prophet-explorer:level', 'guided', (v) => v === 'guided' || v === 'advanced')
  const [editing, setEditing] = useState<Record<Side, boolean>>({ a: false, b: false })
  const [view, setView] = useState<View>({ kind: 'window' })
  const [bands, setBands] = useState(false)
  const fa = useFit(configs.a)
  const fb = useFit(configs.b)

  // A deep link loads its pair once; the hash is then cleared, so a reload keeps the student's own changes.
  useEffect(() => {
    const linked = parsePairParam(param)
    if (!linked) return
    setConfigs(linked)
    history.replaceState(null, '', '#/compare')
  }, [param, setConfigs])

  /** Sets one side; the other follows its validation window, so the two stay comparable. */
  const setSide = (side: Side) => (c: ProphetConfig) =>
    setConfigs((old) => {
      const o = side === 'a' ? old.b : old.a
      const synced = o.validation === c.validation && o.periods === c.periods ? o : { ...o, validation: c.validation, periods: c.periods }
      return side === 'a' ? { a: c, b: synced } : { a: synced, b: c }
    })

  const activePair = PAIRS.findIndex((p) => {
    const c = pairConfigs(p)
    return changedPaths(c.a, configs.a).length === 0 && changedPaths(c.b, configs.b).length === 0
  })
  const loadPair = (k: number) => setConfigs(pairConfigs(PAIRS[k]))

  const ra = fa.result
  const rb = fb.result
  const ready = ra && rb && aligned(ra, rb)
  const pending = fa.pending || fb.pending
  const error = fa.error ?? fb.error
  const presenting = usePresenting()
  const pair = PAIRS[activePair]

  return (
    <>
    {presenting && (
      <PresenterBar
        index={activePair}
        count={PAIRS.length}
        tour="A/B compare"
        title={pair && `${sideName(pair, 'a')} vs ${sideName(pair, 'b')}: ${pair.title}`}
        say={pair ? pair.question : COMPARE_PRESENT_START}
        lookAt={pair?.lookAt}
        stats={
          pair && (
            <>
              <PresenterStat label={`A: setup ${sideName(pair, 'a')} MAE`} value={ready ? ra.metrics.mae : undefined} />
              <PresenterStat label={`B: setup ${sideName(pair, 'b')} MAE`} value={ready ? rb.metrics.mae : undefined} delta={ready ? rb.metrics.mae! - ra.metrics.mae! : undefined} />
            </>
          )
        }
        go={loadPair}
      />
    )}
    <div className="compare-page">
      <details className="intro card" open>
        <summary>
          <span className="section-title">A/B compare</span>
        </summary>
        <p>{COMPARE_INTRO.lead}</p>
        <p className="section-title">How to use it</p>
        <ul>
          {COMPARE_INTRO.howTo.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>

      <PairPicker active={activePair} onPick={loadPair} />

      <div className="sides">
        {(['a', 'b'] as const).map((side) => (
          <SideCard
            key={side}
            side={side}
            config={configs[side]}
            setConfig={setSide(side)}
            fit={side === 'a' ? fa : fb}
            editing={editing[side]}
            toggleEdit={() => setEditing((e) => ({ ...e, [side]: !e[side] }))}
            level={level}
            setLevel={setLevel}
          />
        ))}
      </div>
      <div className="sides-bar">
        <button className="btn small" onClick={() => setConfigs((c) => ({ a: c.b, b: c.a }))} title="Swap A and B">
          ⇄ Swap A and B
        </button>
        <span className="muted small">{COMPARE_CAPTIONS.sharedWindow}</span>
      </div>

      <Differences a={configs.a} b={configs.b} />

      {error && <p className="error card">A fit failed: {error}</p>}
      {!ready ? (
        <p className="muted card pad">
          <span className="spinner inline" /> Fitting both models…
        </p>
      ) : (
        <div className={'compare-results' + (pending ? ' stale' : '')}>
          <MetricsTable a={ra} b={rb} />
          <ChartCard a={ra} b={rb} view={view} setView={setView} bands={bands} setBands={setBands} />
          {ra.config.validation && <GapCard a={ra} b={rb} />}
          <BlocksCard a={ra} b={rb} range={viewRange(view, ra)} />
        </div>
      )}
      {(['a', 'b'] as const).map((side) => (
        <PythonPanel
          key={side}
          snippet={prophetSnippet(configs[side])}
          title={`A/B compare: model ${side.toUpperCase()}`}
          what={`Model ${side.toUpperCase()} from the A/B compare page, fitted with the real Prophet library.`}
          file={`prophet_model_${side}`}
          label={`Show model ${side.toUpperCase()} as Python code`}
        />
      ))}

      <blockquote className="takeaway">
        <b>Takeaway.</b> {COMPARE_TAKEAWAY}
      </blockquote>
    </div>
    </>
  )
}

const tag = (side: Side) => <span className={`ab-tag ${side}`}>{side.toUpperCase()}</span>

function PairPicker({ active, onPick }: { active: number; onPick: (k: number) => void }) {
  const pair = PAIRS[active]
  return (
    <section className="card pair-picker" aria-label="Suggested comparisons">
      <div className="pair-row">
        <span className="section-title">Suggested comparisons</span>
        <div className="pair-buttons">
          {PAIRS.map((p, k) => (
            <button key={p.title} className={'pair-btn' + (k === active ? ' active' : '')} aria-pressed={k === active} onClick={() => onPick(k)}>
              <span className="muted small">
                {sideName(p, 'a')} vs {sideName(p, 'b')}
              </span>{' '}
              {p.title}
            </button>
          ))}
        </div>
        <div className="pair-nav">
          <button className="btn" disabled={active === 0} onClick={() => onPick(active < 0 ? 0 : active - 1)} aria-label="Previous comparison">
            ◀
          </button>
          <button className="btn" disabled={active === PAIRS.length - 1} onClick={() => onPick(active + 1)} aria-label="Next comparison">
            ▶
          </button>
        </div>
      </div>
      {pair ? (
        <div className="pair-text">
          <p className="pair-question">{pair.question}</p>
          <p>
            <b>Look at:</b> {pair.lookAt}
          </p>
        </div>
      ) : (
        <p className="muted small pair-text">Your own comparison. Pick a suggestion above to load a pair of setups with a lesson.</p>
      )}
    </section>
  )
}

/** A side's heading: its setup, a setup plus public holidays, or the student's own settings. */
function sideTitle(c: ProphetConfig): string {
  const setup = matchSetup(c)
  if (setup) return `${setup.n}. ${setup.name}`
  const base = c.countryHolidays && matchSetup({ ...c, countryHolidays: null })
  return base ? `${base.n}. ${base.name} + ${c.countryHolidays} holidays` : 'Your own settings'
}

interface SideProps {
  side: Side
  config: ProphetConfig
  setConfig: (c: ProphetConfig) => void
  fit: ReturnType<typeof useFit>
  editing: boolean
  toggleEdit: () => void
  level: Level
  setLevel: (l: Level) => void
}

function SideCard({ side, config, setConfig, fit, editing, toggleEdit, level, setLevel }: SideProps) {
  const r = fit.result
  return (
    <section className={`card side side-${side}`} aria-label={`Model ${side.toUpperCase()}`}>
      <header className="side-head">
        {tag(side)}
        <div className="side-title">
          <h2>{sideTitle(config)}</h2>
          <p className="muted small">{describeConfig(config)}</p>
        </div>
      </header>
      <div className="side-status muted small" aria-live="polite">
        {fit.pending || !r ? (
          <>
            <span className="spinner inline" /> Fitting…
          </>
        ) : (
          <>
            {r.metrics.mae !== undefined ? <>MAE {r.metrics.mae.toFixed(2)} · </> : null}
            {r.nParams} parameters · fitted in {r.fit.ms.toFixed(0)} ms
          </>
        )}
      </div>
      <div className="side-actions">
        <button className={'btn small' + (editing ? ' active' : '')} aria-expanded={editing} onClick={toggleEdit}>
          {editing ? '▴ Hide settings' : '▾ Edit settings'}
        </button>
        <button className="btn small" onClick={() => setConfig(structuredClone(loadModelConfig() ?? DEFAULT_CONFIG))} title="Load the settings you have in the model workspace">
          From the model
        </button>
        <button className="btn small" onClick={() => openInModel(config)} title="Open these settings in the model workspace">
          Open in the model
        </button>
      </div>
      {editing && (
        <SettingsPanel config={config} setConfig={setConfig} level={level} setLevel={setLevel} idPrefix={`${side}-`} label={`Settings of model ${side.toUpperCase()}`} />
      )}
    </section>
  )
}

/** The settings that differ between A and B, as "label: A → B" chips. */
function Differences({ a, b }: { a: ProphetConfig; b: ProphetConfig }) {
  const paths = changedPaths(a, b).filter((p) => p !== 'validation' && p !== 'periods')
  return (
    <section className="card differences" aria-label="What differs">
      <span className="section-title">What differs</span>
      {paths.length === 0 ? (
        <span className="muted small">Nothing: A and B have the same settings. Edit one side to see what a single setting does.</span>
      ) : (
        <span className="diff-chips">
          {paths.map((p) => {
            const active = settingActive(a, p) || settingActive(b, p)
            return (
              <span key={p} className={'chip diff-chip' + (active ? '' : ' inactive')} title={active ? undefined : 'Has no effect: the setting it belongs to is off on both sides.'}>
                {SETTING_LABEL[p] ?? p}: {tag('a')} {settingValue(a, p)} → {tag('b')} {settingValue(b, p)}
              </span>
            )
          })}
          {paths.length === 1 && <span className="muted small">One change: every difference below is this setting’s effect.</span>}
        </span>
      )}
    </section>
  )
}

const fmt = (v: number | undefined, digits = 2) => (v === undefined || !Number.isFinite(v) ? '–' : v.toFixed(digits))

/** B − A, coloured when lower is better (errors). */
function Diff({ a, b, lowerBetter = true, digits = 2 }: { a?: number; b?: number; lowerBetter?: boolean; digits?: number }) {
  if (a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return <>–</>
  const d = b - a
  const cls = Math.abs(d) < 0.05 || !lowerBetter ? 'flat' : d < 0 ? 'better' : 'worse'
  return (
    <span className={`delta ${cls}`}>
      {d < 0 ? '−' : d > 0 ? '+' : '±'}
      {Math.abs(d).toFixed(digits)}
    </span>
  )
}

function MetricRow({ label, help, a, b, digits = 2, lowerBetter = true, primary }: { label: string; help?: ReactNode; a?: number; b?: number; digits?: number; lowerBetter?: boolean; primary?: boolean }) {
  return (
    <tr className={primary ? 'primary-row' : ''}>
      <td>
        {label} {help && <Help>{help}</Help>}
      </td>
      <td className="num">{fmt(a, digits)}</td>
      <td className="num">{fmt(b, digits)}</td>
      <td className="num">
        <Diff a={a} b={b} digits={digits} lowerBetter={lowerBetter} />
      </td>
    </tr>
  )
}

function MetricsTable({ a, b }: { a: FitResult; b: FitResult }) {
  const ma = a.metrics
  const mb = b.metrics
  const validation = a.config.validation
  const days = validation ? daysBetter(a, b) : undefined
  const pa = peak(a)
  const pb = peak(b)
  return (
    <section className="card compare-metrics">
      <h2>{validation ? `Scores on the ${a.config.periods} held-out days` : `Forecasts for the next ${a.config.periods} days`}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Metric</th>
              <th className="num">{tag('a')}</th>
              <th className="num">{tag('b')}</th>
              <th className="num">B − A</th>
            </tr>
          </thead>
          <tbody>
            {validation ? (
              <>
                <MetricRow label="MAE" help={term('mae')} a={ma.mae} b={mb.mae} primary />
                <MetricRow label="RMSE" help={term('rmse')} a={ma.rmse} b={mb.rmse} />
                <MetricRow label="Event-days MAE" help={term('eventMae')} a={ma.eventMae} b={mb.eventMae} />
              </>
            ) : (
              <>
                <tr className="primary-row">
                  <td>
                    Predicted peak <Help>The highest predicted value in the forecast horizon, and its date.</Help>
                  </td>
                  <td className="num">
                    {pa.value.toFixed(1)} <span className="muted small">{a.ds[pa.i]}</span>
                  </td>
                  <td className="num">
                    {pb.value.toFixed(1)} <span className="muted small">{b.ds[pb.i]}</span>
                  </td>
                  <td className="num">
                    <Diff a={pa.value} b={pb.value} lowerBetter={false} digits={1} />
                  </td>
                </tr>
                <tr>
                  <td>
                    Gap between the forecasts <Help>The average distance between A’s and B’s forecast over the horizon, in points. There is no data to score a forecast against, so this only says how much the two disagree.</Help>
                  </td>
                  <td className="num" colSpan={3}>
                    {forecastGap(a, b).toFixed(2)} points
                  </td>
                </tr>
              </>
            )}
            <MetricRow label="Train MAE" help={<>The error on the data the model was fitted on. {term('overfitting')}</>} a={ma.trainMae} b={mb.trainMae} />
            <MetricRow label="Parameters" help="Number of fitted parameters: trend, changepoints, one per Fourier term, event day and regressor, and the noise." a={a.nParams} b={b.nParams} digits={0} lowerBetter={false} />
            {days && (
              <tr>
                <td>
                  Days closer to the data <Help>On how many held-out days each model’s prediction is closer to the actual value. MAE averages the size of the errors; this only counts who wins each day.</Help>
                </td>
                <td className="num">{days.a}</td>
                <td className="num">{days.b}</td>
                <td className="num muted small">of {days.total}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

interface ChartCardProps {
  a: FitResult
  b: FitResult
  view: View
  setView: (v: View) => void
  bands: boolean
  setBands: (v: boolean) => void
}

function ChartCard({ a, b, view, setView, bands, setBands }: ChartCardProps) {
  const height = useStageHeight(400)
  const [from, to] = viewRange(view, a)
  return (
    <section className="card chart-card">
      <header className="chart-head">
        <h2>{a.config.validation ? 'Both predictions against the actual data' : 'Both forecasts'}</h2>
        <div className="view-controls">
          <div className="segmented" role="radiogroup" aria-label="Display window">
            {VIEWS.map(([kind, label]) => (
              <button key={kind} role="radio" aria-checked={view.kind === kind} className={view.kind === kind ? 'active' : ''} onClick={() => setView({ kind })}>
                {kind === 'window' && !a.config.validation ? 'Forecast horizon' : label}
              </button>
            ))}
          </div>
          {view.kind === 'custom' && (
            <button className="link" onClick={() => setView({ kind: 'window' })}>
              Reset zoom
            </button>
          )}
        </div>
      </header>
      <CompareChart a={a} b={b} from={from} to={to} bands={bands} height={height} onZoom={(f, t) => setView({ kind: 'custom', from: f, to: t })} />
      <footer className="chart-foot">
        <span className="key">
          <span className="key-line actual" /> Actual (training)
        </span>
        {a.config.validation && (
          <span className="key">
            <span className="key-dot" /> Actual (held out)
          </span>
        )}
        <span className="key">
          <span className="key-line a" /> {tag('a')}
        </span>
        <span className="key">
          <span className="key-line b" /> {tag('b')}
        </span>
        <label className="key fit-toggle">
          <input type="checkbox" checked={bands} onChange={(e) => setBands(e.target.checked)} /> Show both 80% intervals <Help>{term('uncertaintyInterval')}</Help>
        </label>
      </footer>
      <p className="caption muted">{a.config.validation ? COMPARE_CAPTIONS.chart : COMPARE_CAPTIONS.chartForecast}</p>
    </section>
  )
}

const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`

/** Where in the validation window the MAE difference comes from. */
function GapCard({ a, b }: { a: FitResult; b: FitResult }) {
  const gap = errorGap(a, b)
  const days = a.day.slice(a.nTrain)
  const zeros = gap.map(() => 0)
  const pos = gap.map((g) => Math.max(0, g))
  const neg = gap.map((g) => Math.min(0, g))
  const d = daysBetter(a, b)
  const maeDiff = a.metrics.mae! - b.metrics.mae!
  return (
    <section className="card gap-card">
      <h3>
        Where B wins <span className="muted small">(above zero: {tag('b')} is closer · below zero: {tag('a')} is closer)</span>
      </h3>
      <LineChart
        days={days}
        series={[{ ys: gap, className: 'stroke-thin' }]}
        format={signed}
        yTitle="points"
        height={200}
        underlay={(x, _box, y) => (
          <>
            <path className="gap-b" d={areaPath(days, zeros, pos, x, y)} />
            <path className="gap-a" d={areaPath(days, neg, zeros, x, y)} />
          </>
        )}
      />
      <p className="gap-stat">
        {Math.abs(maeDiff) < 0.005 ? (
          'Both models have the same MAE.'
        ) : (
          <>
            {maeDiff > 0 ? tag('b') : tag('a')} has the lower MAE by {Math.abs(maeDiff).toFixed(2)} points a day on average.
          </>
        )}{' '}
        {tag('b')} is closer to the data on {d.b} of {d.total} days, {tag('a')} on {d.a}.
      </p>
      <p className="caption muted">{COMPARE_CAPTIONS.gap}</p>
    </section>
  )
}

const BLOCK_LABEL: Record<Block, string> = {
  trend: 'Trend',
  yearly: 'Yearly',
  weekly: 'Weekly',
  events: 'NFL events',
  holidays: 'Public holidays',
  regressor: 'Season regressor',
}

/** Largest single-row effect (signed) over rows [from, to). */
function largest(xs: number[], from: number, to: number): number {
  let best = 0
  for (let i = from; i < to; i++) if (Math.abs(xs[i]) > Math.abs(best)) best = xs[i]
  return best
}

/** Each building block of A and B in points: a table over the window, and one small chart per block. */
function BlocksCard({ a, b, range }: { a: FitResult; b: FitResult; range: [number, number] }) {
  const rows = BLOCKS.map((block) => ({ block, ca: contribution(a, block), cb: contribution(b, block) })).filter((r) => r.ca || r.cb)
  const w0 = a.nTrain
  const w1 = a.day.length
  const i0 = bisect(a.day, range[0])
  const i1 = Math.max(i0 + 2, bisect(a.day, range[1] + 1))
  const days = a.day.slice(i0, i1)
  const windowName = a.config.validation ? 'validation window' : 'forecast horizon'
  const cell = (xs: number[] | undefined, f: (xs: number[]) => number) => (xs ? f(xs).toFixed(1) : <span className="muted">off</span>)

  return (
    <section className="card compare-blocks">
      <h2>Building blocks</h2>
      <p className="caption muted">{COMPARE_CAPTIONS.blocks}</p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Block</th>
              <th className="num">Average {tag('a')}</th>
              <th className="num">Average {tag('b')}</th>
              <th className="num">Largest {tag('a')}</th>
              <th className="num">Largest {tag('b')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ block, ca, cb }) => (
              <tr key={block}>
                <td className="nowrap">
                  <span className={`swatch comp-${block}`} /> {BLOCK_LABEL[block]}
                </td>
                <td className="num">{cell(ca, (xs) => meanAbs(xs, w0, w1))}</td>
                <td className="num">{cell(cb, (xs) => meanAbs(xs, w0, w1))}</td>
                <td className="num">{block === 'trend' ? '' : cell(ca, (xs) => largest(xs, w0, w1))}</td>
                <td className="num">{block === 'trend' ? '' : cell(cb, (xs) => largest(xs, w0, w1))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Table: points over the {windowName} ({a.ds[w0]} → {a.ds[w1 - 1]}); for the trend, its average level. Charts: the days shown in the chart above ({formatDay(days[0])} → {formatDay(days[days.length - 1])}).
      </p>
      <div className="block-grid">
        {rows.map(({ block, ca, cb }) => (
          <div key={block} className="block-chart">
            <h3>
              <span className={`swatch comp-${block}`} /> {BLOCK_LABEL[block]}
              {!ca && <span className="muted small"> · off in A</span>}
              {!cb && <span className="muted small"> · off in B</span>}
            </h3>
            {block === 'weekly' ? (
              <WeeklyBars a={a} ca={ca} cb={cb} from={w0} to={w1} />
            ) : (
              <LineChart
                days={days}
                series={[...(ca ? [{ ys: ca.slice(i0, i1), className: 'stroke-a' }] : []), ...(cb ? [{ ys: cb.slice(i0, i1), className: 'stroke-b', dashed: true }] : [])]}
                format={(v) => String(Number(v.toFixed(1)))}
                yTitle="points"
                zero={block !== 'trend'}
                height={180}
                marker={a.nTrain >= i0 && a.nTrain < i1 ? { day: a.day[a.nTrain] } : undefined}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** The weekly block as an average week, in season and off-season, A next to B (a daily line over a year is unreadable). */
function WeeklyBars({ a, ca, cb, from, to }: { a: FitResult; ca?: number[]; cb?: number[]; from: number; to: number }) {
  const pa = ca && weekdayProfile(ca, a.day, from, to)
  const pb = cb && weekdayProfile(cb, a.day, from, to)
  const groups: BarGroup[] = [
    ...(pa ? [{ name: 'A in season', values: pa.season, className: 'fill-a' }] : []),
    ...(pb ? [{ name: 'B in season', values: pb.season, className: 'fill-b' }] : []),
    ...(pa ? [{ name: 'A off-season', values: pa.off, className: 'fill-a faint' }] : []),
    ...(pb ? [{ name: 'B off-season', values: pb.off, className: 'fill-b faint' }] : []),
  ]
  return (
    <>
      <BarChart categories={WEEKDAYS} groups={groups} format={(v) => String(Number(v.toFixed(1)))} yTitle="points" height={180} />
      <div className="mini-legend">
        {groups.map((g) => (
          <span key={g.name}>
            <span className={'swatch ' + g.className} /> {g.name}
          </span>
        ))}
      </div>
    </>
  )
}
