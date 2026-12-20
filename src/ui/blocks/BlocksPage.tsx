import type { ReactNode } from 'react'
import { BLOCK_IDS, BLOCKS, BLOCKS_INTRO, type BlockId } from '../../content/blocks'
import type { PySnippet } from '../../sim/python'
import type { FitResult } from '../../sim/types'
import { Help } from '../controls'
import { usePresenting } from '../present/context'
import { PresenterBar } from '../present/PresenterBar'
import { PythonPanel } from '../python/PythonPanel'
import { href } from '../routes'
import { ChangepointsPlayground } from './ChangepointsPlayground'
import { EventsPlayground } from './EventsPlayground'
import { FourierPlayground } from './FourierPlayground'
import { RegressorPlayground } from './RegressorPlayground'
import '../model/model.css'
import './blocks.css'

const PLAYGROUNDS: Record<BlockId, () => ReactNode> = {
  changepoints: () => <ChangepointsPlayground />,
  fourier: () => <FourierPlayground />,
  events: () => <EventsPlayground />,
  regressor: () => <RegressorPlayground />,
}

export function BlocksPage({ param }: { param?: string }) {
  const id: BlockId = BLOCK_IDS.includes(param as BlockId) ? (param as BlockId) : 'changepoints'
  const presenting = usePresenting()
  const text = BLOCKS[id]
  return (
    <>
    {presenting && (
      <PresenterBar
        index={BLOCK_IDS.indexOf(id)}
        count={BLOCK_IDS.length}
        tour="Building blocks"
        title={text.title}
        say={text.intro}
        lookLabel="Try this:"
        lookAt={
          <ol>
            {text.tryThis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        }
        go={(k) => BLOCK_IDS[k] && (window.location.hash = href('blocks', BLOCK_IDS[k]))}
      />
    )}
    <div className="blocks-page">
      <nav className="block-tabs" aria-label="Building blocks">
        {BLOCK_IDS.map((b) => (
          <a key={b} href={href('blocks', b)} className={'block-tab' + (b === id ? ' active' : '')} aria-current={b === id ? 'page' : undefined}>
            <span className={`swatch comp-${BLOCK_COMP[b]}`} /> {BLOCKS[b].short}
          </a>
        ))}
        <span className="muted small block-tabs-note">{BLOCKS_INTRO}</span>
      </nav>
      {/* key: each playground starts from its own defaults when you switch. */}
      <div key={id}>{PLAYGROUNDS[id]()}</div>
    </div>
    </>
  )
}

const BLOCK_COMP: Record<BlockId, string> = { changepoints: 'trend', fourier: 'yearly', events: 'events', regressor: 'regressor' }

interface PlaygroundProps {
  id: BlockId
  controls: ReactNode
  /** The current fit (undefined while the first one runs). */
  result?: FitResult
  pending: boolean
  error?: string
  readouts?: ReactNode
  children?: ReactNode
  /** The playground's current model as a Prophet script, shown below the charts. */
  python?: PySnippet
}

/** Shared layout: controls on the left; intro, readouts, charts and takeaway on the right. */
export function Playground({ id, controls, result, pending, error, readouts, children, python }: PlaygroundProps) {
  const text = BLOCKS[id]
  return (
    <div className="model-page playground">
      <aside className="settings card" aria-label={`${text.short} settings`}>
        <div className="settings-head">
          <h2>{text.short}</h2>
        </div>
        <p className="muted small base-note">{text.base}</p>
        {controls}
      </aside>

      <div className="model-main">
        <details className="intro card" open>
          <summary>
            <span className="section-title">{text.title}</span>
          </summary>
          <p>{text.intro}</p>
          <p className="section-title">Try this</p>
          <ol>
            {text.tryThis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </details>

        {error && <p className="error card">The fit failed: {error}</p>}
        {!result ? (
          <p className="muted card pad">
            <span className="spinner inline" /> Fitting the model…
          </p>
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
                </>
              )}
            </div>
            {readouts && <div className={'readouts' + (pending ? ' stale' : '')}>{readouts}</div>}
            <div className={pending ? 'stale' : ''}>{children}</div>
          </>
        )}

        {python && <PythonPanel snippet={python} title={`Building block: ${text.short}`} what={`The model of the ${text.short} playground, fitted with the real Prophet library.`} file={`prophet_${id}`} />}

        <blockquote className="takeaway">
          <b>Takeaway.</b> {text.takeaway}
        </blockquote>
      </div>
    </div>
  )
}

/** A small number card; `base` shows the change against a reference value. */
export function Readout({ label, value, sub, help, delta }: { label: string; value: string; sub?: ReactNode; help?: ReactNode; delta?: number }) {
  return (
    <div className="readout">
      <span className="muted small">
        {label} {help && <Help>{help}</Help>}
      </span>
      <b>
        {value}
        {delta !== undefined && Number.isFinite(delta) && (
          <span className={'delta ' + (Math.abs(delta) < 0.05 ? 'flat' : delta < 0 ? 'better' : 'worse')}>
            {' '}
            {delta < 0 ? '−' : '+'}
            {Math.abs(delta).toFixed(2)}
          </span>
        )}
      </b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  )
}

/** A chart with its title and how-to-read caption. */
export function ChartPanel({ title, caption, children, wide }: { title: ReactNode; caption: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={'card chart-panel' + (wide ? ' wide' : '')}>
      <h3>{title}</h3>
      {children}
      <p className="caption muted">{caption}</p>
    </section>
  )
}
