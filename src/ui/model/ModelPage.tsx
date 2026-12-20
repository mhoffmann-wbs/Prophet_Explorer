import { useState } from 'react'
import { BAND_SPLIT, MODEL_INTRO, TAKEAWAY } from '../../content/model'
import { term } from '../../content/glossary'
import { DEFAULT_CONFIG } from '../../sim/config'
import { fromDay, toDay } from '../../sim/data'
import { prophetSnippet } from '../../sim/python'
import { TOUR_STEPS } from '../../sim/tour'
import type { FitResult } from '../../sim/types'
import { Help } from '../controls'
import { usePresenting } from '../present/context'
import { ModelTourBar } from '../present/ModelTourBar'
import { PythonPanel } from '../python/PythonPanel'
import { Decomposition } from './Decomposition'
import { ExperimentLog } from './ExperimentLog'
import { useExperiments } from './experiments'
import { ForecastChart } from './ForecastChart'
import { MetricCards } from './MetricCards'
import { SettingsPanel, type Level } from './SettingsPanel'
import { CONFIG_STORAGE_KEY, isConfig, useFit, useStored } from './state'
import './model.css'
import { useStageHeight } from '../present/stage'

/** Display window: a view setting only, so changing it never refits. */
type View = { kind: 'full' | '3y' | '6m' } | { kind: 'custom'; from: number; to: number }

const VIEWS = [
  ['full', 'Full history'],
  ['3y', 'Last 3 years'],
  ['6m', 'Last 6 months'],
] as const

function viewRange(view: View, r: FitResult): [number, number] {
  const first = r.day[0]
  const last = r.day[r.day.length - 1]
  // "Last …" counts back from the last observed day, like the original app; the forecast stays visible.
  const lastData = r.config.validation ? last : r.day[r.nTrain - 1]
  if (view.kind === 'custom') return [Math.max(first, view.from), Math.min(last, view.to)]
  if (view.kind === '6m') return [lastData - 180, last]
  if (view.kind === '3y') {
    const d = new Date(lastData * 86_400_000)
    return [Date.UTC(d.getUTCFullYear() - 3, d.getUTCMonth(), d.getUTCDate()) / 86_400_000, last]
  }
  return [first, last]
}

export function ModelPage() {
  const [config, setConfig] = useStored(CONFIG_STORAGE_KEY, DEFAULT_CONFIG, isConfig)
  const [level, setLevel] = useStored<Level>('prophet-explorer:level', 'guided', (v) => v === 'guided' || v === 'advanced')
  const [view, setView] = useState<View>({ kind: 'full' })
  const [showFit, setShowFit] = useState(false)
  const [showTrendBand, setShowTrendBand] = useState(false)
  const { result, pending, error } = useFit(config)
  const experiments = useExperiments(result)
  const presenting = usePresenting()
  // Presenter walk-through: -1 = not started. A step loads its config and shows the last 3 years (the validation year large).
  const [step, setStep] = useStored('prophet-explorer:tour-step', -1, (v) => Number.isInteger(v) && (v as number) >= -1 && (v as number) < TOUR_STEPS.length)
  const goStep = (k: number) => {
    if (k < 0 || k >= TOUR_STEPS.length) return
    setStep(k)
    setConfig(structuredClone(TOUR_STEPS[k].config))
    setView({ kind: '3y' })
  }

  return (
    <>
    {presenting && <ModelTourBar step={step} go={goStep} config={config} />}
    <div className="model-page">
      <SettingsPanel config={config} setConfig={setConfig} level={level} setLevel={setLevel} />

      <div className="model-main">
        <details className="intro card" open>
          <summary>
            <span className="section-title">How to use this page</span>
          </summary>
          <p>{MODEL_INTRO.lead}</p>
          <p className="section-title">Try this</p>
          <ol>
            {MODEL_INTRO.tryThis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </details>

        {error && <p className="error card">The fit failed: {error}</p>}
        {!result ? (
          <p className="muted card pad">Fitting the model…</p>
        ) : (
          <>
            <div className={'fit-status muted' + (pending ? ' pending' : '')} aria-live="polite">
              {pending ? (
                <>
                  <span className="spinner" /> Fitting…
                </>
              ) : (
                <>
                  Fitted in {result.fit.ms.toFixed(0)} ms · {result.nParams} parameters
                  {!result.fit.converged && ' · did not fully converge'}
                </>
              )}
            </div>

            <div className={pending ? 'stale' : ''}>
              <MetricCards result={result} />
            </div>

            <ExperimentLog log={experiments.log} current={config.validation ? config : undefined} onLoad={setConfig} onClear={experiments.clear} />

            <ChartCard result={result} pending={pending} view={view} setView={setView} showFit={showFit} setShowFit={setShowFit} showTrendBand={showTrendBand} setShowTrendBand={setShowTrendBand} />

            <div className={pending ? 'stale' : ''}>
              <Decomposition result={result} />
            </div>

            <PythonPanel snippet={prophetSnippet(config)} title="Prophet Explorer: your model" what="Your model from the Model page, fitted with the real Prophet library." />

            <blockquote className="takeaway">
              <b>Takeaway.</b> {TAKEAWAY}
            </blockquote>
          </>
        )}
      </div>
    </div>
    </>
  )
}

interface ChartCardProps {
  result: FitResult
  pending: boolean
  view: View
  setView: (v: View) => void
  showFit: boolean
  setShowFit: (v: boolean) => void
  showTrendBand: boolean
  setShowTrendBand: (v: boolean) => void
}

function ChartCard({ result, pending, view, setView, showFit, setShowFit, showTrendBand, setShowTrendBand }: ChartCardProps) {
  const [from, to] = viewRange(view, result)
  const validation = result.config.validation
  const height = useStageHeight(420)
  return (
    <section className="card chart-card">
      <header className="chart-head">
        <h2>{validation ? 'Accuracy check: actual vs. predicted' : 'Interest forecast'}</h2>
        <div className="view-controls">
          <div className="segmented" role="radiogroup" aria-label="Display window">
            {VIEWS.map(([kind, label]) => (
              <button key={kind} role="radio" aria-checked={view.kind === kind} className={view.kind === kind ? 'active' : ''} onClick={() => setView({ kind })}>
                {label}
              </button>
            ))}
            <button role="radio" aria-checked={view.kind === 'custom'} className={view.kind === 'custom' ? 'active' : ''} onClick={() => setView({ kind: 'custom', from, to })}>
              Custom
            </button>
          </div>
          {view.kind === 'custom' && (
            <span className="date-range">
              <input type="date" value={fromDay(from)} min={result.ds[0]} max={fromDay(to)} onChange={(e) => e.target.value && setView({ ...view, from: toDay(e.target.value) })} />
              –
              <input type="date" value={fromDay(to)} min={fromDay(from)} max={result.ds[result.ds.length - 1]} onChange={(e) => e.target.value && setView({ ...view, to: toDay(e.target.value) })} />
            </span>
          )}
        </div>
      </header>
      <div className={pending ? 'stale' : ''}>
        <ForecastChart result={result} from={from} to={to} showFit={showFit} showTrendBand={showTrendBand} height={height} onZoom={(a, b) => setView({ kind: 'custom', from: a, to: b })} />
      </div>
      <footer className="chart-foot">
        <span className="key">
          <span className="key-line actual" /> {validation ? 'Actual (training)' : 'Actual'}
        </span>
        {validation && (
          <span className="key">
            <span className="key-dot" /> Actual (ground truth)
          </span>
        )}
        <span className="key">
          <span className="key-line pred" /> {validation ? 'Validation prediction' : 'Forecast'}
        </span>
        <span className="key">
          <span className="key-band" /> 80% uncertainty interval <Help>{term('uncertaintyInterval')}</Help>
        </span>
        {showTrendBand && (
          <span className="key">
            <span className="key-band trend" /> {BAND_SPLIT.key}
          </span>
        )}
        <label className="key fit-toggle">
          <input type="checkbox" checked={showFit} onChange={(e) => setShowFit(e.target.checked)} /> Show the fit on the training data
        </label>
        <label className="key fit-toggle">
          <input type="checkbox" checked={showTrendBand} onChange={(e) => setShowTrendBand(e.target.checked)} /> {BAND_SPLIT.label} <Help>{BAND_SPLIT.help}</Help>
        </label>
        <span className="muted hint">Drag across the chart to zoom in.</span>
      </footer>
    </section>
  )
}
