import { useState } from 'react'
import { term } from '../../content/glossary'
import { CHANGE_LABEL, SETUP_TEXT, SETUPS_INTRO, SETUPS_TAKEAWAY } from '../../content/setups'
import { changedPaths, SETUPS, setupById, type Setup } from '../../sim/setups'
import type { FitResult } from '../../sim/types'
import { linear, niceTicks } from '../charts/scale'
import { useWidth } from '../charts/useWidth'
import { Help } from '../controls'
import { usePresenting } from '../present/context'
import { PresenterBar, PresenterStat } from '../present/PresenterBar'
import { ForecastChart } from '../model/ForecastChart'
import { openInModel } from '../model/state'
import { compareHref, href } from '../routes'
import { useScoreboard } from './useScoreboard'
import '../model/model.css'
import './setups.css'
import { prophetSnippet } from '../../sim/python'
import { PythonPanel } from '../python/PythonPanel'
import { useStageHeight } from '../present/stage'

type Results = Record<string, FitResult>

const select = (id: string) => (window.location.hash = href('setups', id))

/** What a setup adds to the one it builds on, as chip labels. */
function changes(s: Setup): string[] {
  if (!s.builds) return ['trend only, no seasonality']
  return changedPaths(setupById(s.builds)!.config, s.config).map((p) => CHANGE_LABEL[p] ?? p)
}

/** The setup with the lowest validation MAE among those already fitted. */
function bestId(results: Results): string | undefined {
  let best: string | undefined
  for (const [id, r] of Object.entries(results)) if (!best || r.metrics.mae! < results[best].metrics.mae!) best = id
  return best
}

export function SetupsPage({ param }: { param?: string }) {
  const selected = setupById(param ?? '') ?? SETUPS[0]
  const { results, error, done } = useScoreboard(param)
  const best = done === SETUPS.length ? bestId(results) : undefined
  const presenting = usePresenting()

  return (
    <>
    {presenting && <SetupsBar setup={selected} results={results} />}
    <div className="setups-page">
      <details className="intro card" open>
        <summary>
          <span className="section-title">Setups &amp; scoreboard</span>
        </summary>
        <p>{SETUPS_INTRO.lead}</p>
        <p className="section-title">How to read the scoreboard</p>
        <ul>
          {SETUPS_INTRO.howToRead.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>

      {error && <p className="error card">A fit failed: {error}</p>}
      <div className="fit-status muted" aria-live="polite">
        {done < SETUPS.length ? (
          <>
            <span className="spinner" /> Fitting setup {done + 1} of {SETUPS.length}…
          </>
        ) : (
          <>All {SETUPS.length} setups fitted in your browser, scored on the same 365 validation days.</>
        )}
      </div>

      <section className="card scoreboard">
        <header className="scoreboard-head">
          <h2>Scoreboard</h2>
          <span className="scoreboard-key">
            <span className="key">
              <span className="key-swatch mae" /> MAE <Help>{term('mae')}</Help>
            </span>
            <span className="key">
              <span className="key-swatch event" /> Event-days MAE <Help>{term('eventMae')}</Help>
            </span>
          </span>
        </header>
        <ScoreboardChart results={results} selected={selected.id} best={best} />
        <ScoreboardTable results={results} selected={selected.id} best={best} />
      </section>

      <SetupDetail key={selected.id} setup={selected} result={results[selected.id]} base={selected.builds ? results[selected.builds] : undefined} />

      <blockquote className="takeaway">
        <b>Takeaway.</b> {SETUPS_TAKEAWAY}
      </blockquote>
    </div>
    </>
  )
}

/** Presenter: ◀ ▶ walk through the nine setups, with each one's lesson and its numbers against the setup it builds on. */
function SetupsBar({ setup: s, results }: { setup: Setup; results: Results }) {
  const text = SETUP_TEXT[s.id]
  const r = results[s.id]?.metrics
  const base = s.builds ? results[s.builds]?.metrics : undefined
  const builds = s.builds ? setupById(s.builds) : undefined
  return (
    <PresenterBar
      index={SETUPS.indexOf(s)}
      count={SETUPS.length}
      tour="Setups"
      title={`${s.n}. ${s.name}`}
      say={text.lesson}
      lookAt={text.lookAt}
      stats={
        <>
          <PresenterStat label={builds ? `MAE (vs. setup ${builds.n})` : 'MAE'} value={r?.mae} delta={r && base ? r.mae! - base.mae! : undefined} />
          <PresenterStat label={builds ? `Event-days MAE (vs. ${builds.n})` : 'Event-days MAE'} value={r?.eventMae} delta={r && base ? r.eventMae! - base.eventMae! : undefined} />
        </>
      }
      go={(k) => SETUPS[k] && select(SETUPS[k].id)}
    />
  )
}

const ROW_H = 30

/** Horizontal bars per setup: validation MAE and event-days MAE on one shared axis. */
function ScoreboardChart({ results, selected, best }: { results: Results; selected: string; best?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const max = Math.max(12, ...Object.values(results).map((r) => Math.max(r.metrics.mae!, r.metrics.eventMae ?? 0)))
  const ticks = niceTicks(0, max, 6)
  const top = ticks[ticks.length - 1]
  // Narrow screens: the label sits above its bars instead of beside them, so long names never overlap a bar.
  const stacked = width < 560
  const labelW = stacked ? 6 : 210
  const rowH = stacked ? ROW_H + 16 : ROW_H
  const barTop = stacked ? 16 : 0
  const x = linear(0, top, labelW, Math.max(labelW + 60, width - 44))
  const height = SETUPS.length * rowH + 26

  return (
    <div ref={ref} className="scoreboard-chart">
      <svg className="chart" width={width} height={height} role="img" aria-label="Validation MAE and event-days MAE per setup">
        <g className="axis">
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={x(t)} x2={x(t)} y1={0} y2={height - 20} />
              <text x={x(t)} y={height - 6} textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
        </g>
        {SETUPS.map((s, i) => {
          const r = results[s.id]
          const y = i * rowH
          return (
            <g key={s.id} className={'sb-row' + (s.id === selected ? ' selected' : '')} onClick={() => select(s.id)}>
              <rect className="sb-hit" x={0} y={y} width={width} height={rowH} />
              <text className="sb-label" x={6} y={stacked ? y + 13 : y + ROW_H / 2 + 4}>
                {s.n}. {s.name}
              </text>
              {r ? (
                <>
                  <rect className="sb-bar mae" x={x(0)} y={y + barTop + 5} width={Math.max(0, x(r.metrics.mae!) - x(0))} height={11} rx={2} />
                  {r.metrics.eventMae !== undefined && (
                    <rect className="sb-bar event" x={x(0)} y={y + barTop + 17} width={Math.max(0, x(r.metrics.eventMae) - x(0))} height={7} rx={2} />
                  )}
                  <text className={'sb-value' + (s.id === best ? ' best' : '')} x={x(r.metrics.mae!) + 5} y={y + barTop + 15}>
                    {r.metrics.mae!.toFixed(2)}
                    {s.id === best && ' ★'}
                  </text>
                </>
              ) : (
                <text className="sb-value muted" x={x(0) + 4} y={y + barTop + 19}>
                  fitting…
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

const fmt = (v: number | undefined) => (v === undefined ? '–' : v.toFixed(2))

function Delta({ value, base }: { value?: number; base?: number }) {
  if (value === undefined || base === undefined) return null
  const d = value - base
  const cls = Math.abs(d) < 0.1 ? 'flat' : d < 0 ? 'better' : 'worse'
  return (
    <span className={`delta ${cls}`} title="Change against the setup it builds on">
      {d < 0 ? '−' : '+'}
      {Math.abs(d).toFixed(2)}
    </span>
  )
}

function ScoreboardTable({ results, selected, best }: { results: Results; selected: string; best?: string }) {
  return (
    <div className="table-wrap">
      <table className="table scoreboard-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Setup</th>
            <th>Adds</th>
            <th className="num">MAE</th>
            <th className="num">RMSE</th>
            <th className="num">Event-days MAE</th>
            <th className="num">Train MAE</th>
            <th className="num">Params</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {SETUPS.map((s) => {
            const m = results[s.id]?.metrics
            const b = s.builds ? results[s.builds]?.metrics : undefined
            return (
              <tr
                key={s.id}
                className={'clickable' + (s.id === selected ? ' current' : '') + (s.id === best ? ' best' : '')}
                onClick={() => select(s.id)}
                aria-selected={s.id === selected}
              >
                <td className="muted">{s.n}</td>
                <td className="strong nowrap">{s.name}</td>
                <td>
                  {s.builds && <span className="muted small">on {setupById(s.builds)!.n}: </span>}
                  {changes(s).map((c) => (
                    <span key={c} className="chip">
                      {c}
                    </span>
                  ))}
                </td>
                <td className="num strong">
                  {fmt(m?.mae)} <Delta value={m?.mae} base={b?.mae} />
                </td>
                <td className="num">{fmt(m?.rmse)}</td>
                <td className="num">
                  {fmt(m?.eventMae)} <Delta value={m?.eventMae} base={b?.eventMae} />
                </td>
                <td className="num">{fmt(m?.trainMae)}</td>
                <td className="num">{results[s.id]?.nParams ?? '–'}</td>
                <td className="nowrap">
                  <button
                    className="btn small"
                    onClick={(e) => {
                      e.stopPropagation()
                      openInModel(s.config)
                    }}
                  >
                    Open in the model
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** The selected setup: its lesson, its numbers against the setup it builds on, and its forecast on the validation year. */
function SetupDetail({ setup: s, result: r, base }: { setup: Setup; result?: FitResult; base?: FitResult }) {
  const text = SETUP_TEXT[s.id]
  const i = SETUPS.indexOf(s)
  const prev = SETUPS[i - 1]
  const next = SETUPS[i + 1]
  const [zoom, setZoom] = useState<[number, number]>()
  const builds = s.builds ? setupById(s.builds) : undefined

  return (
    <section className="card setup-detail" aria-label={`Setup ${s.n}`}>
      <header className="setup-detail-head">
        <div>
          <div className="muted small">
            Setup {s.n} of {SETUPS.length}
            {builds && (
              <>
                {' '}
                · builds on {builds.n}. {builds.name}
              </>
            )}
          </div>
          <h2>{s.name}</h2>
        </div>
        <div className="setup-nav">
          <button className="btn" disabled={!prev} onClick={() => prev && select(prev.id)} aria-label="Previous setup">
            ◀
          </button>
          <button className="btn" disabled={!next} onClick={() => next && select(next.id)} aria-label="Next setup">
            ▶
          </button>
          {builds && (
            <a className="btn" href={compareHref(builds.n, s.n)} title={`Setup ${builds.n} and setup ${s.n} side by side on the A/B compare page`}>
              Compare with {builds.n}
            </a>
          )}
          <button className="btn primary" onClick={() => openInModel(s.config)}>
            Open in the model
          </button>
        </div>
      </header>

      <p className="lesson">{text.lesson}</p>
      <div className="setup-text">
        <p>{text.explain}</p>
        <p>
          <b>Look at:</b> {text.lookAt}
        </p>
        <p className="chips">
          {changes(s).map((c) => (
            <span key={c} className="chip">
              {builds ? '+ ' : ''}
              {c}
            </span>
          ))}
        </p>
      </div>

      {!r ? (
        <p className="muted pad">
          <span className="spinner inline" /> Fitting this setup…
        </p>
      ) : (
        <>
          <div className="setup-stats">
            <Stat label="MAE" value={r.metrics.mae} base={base?.metrics.mae} />
            <Stat label="Event-days MAE" value={r.metrics.eventMae} base={base?.metrics.eventMae} />
            <Stat label="Train MAE" value={r.metrics.trainMae} base={base?.metrics.trainMae} />
            <div className="setup-stat">
              <span className="muted small">Parameters</span>
              <b>{r.nParams}</b>
              {base && <span className="muted small">{base.nParams} before</span>}
            </div>
          </div>
          <SetupChart result={r} zoom={zoom} setZoom={setZoom} />
        </>
      )}
      <PythonPanel snippet={prophetSnippet(s.config)} title={`Setup ${s.n}: ${s.name}`} what={`Setup ${s.n} (${s.name}) fitted with the real Prophet library.`} file={`prophet_${s.id.replace(/-/g, '_')}`} label={`Show setup ${s.n} as Python code`} />
    </section>
  )
}

function Stat({ label, value, base }: { label: string; value?: number; base?: number }) {
  return (
    <div className="setup-stat">
      <span className="muted small">{label}</span>
      <b>
        {fmt(value)} <Delta value={value} base={base} />
      </b>
    </div>
  )
}

/** The validation year plus the 3 months before it, so the hand-over from training to forecast is visible. */
function SetupChart({ result: r, zoom, setZoom }: { result: FitResult; zoom?: [number, number]; setZoom: (z?: [number, number]) => void }) {
  const last = r.day[r.day.length - 1]
  const [from, to] = zoom ?? [r.day[r.nTrain] - 90, last]
  const height = useStageHeight(340)
  return (
    <div className="setup-chart">
      <ForecastChart result={r} from={from} to={to} showFit={false} height={height} onZoom={(a, b) => setZoom([a, b])} />
      <p className="muted small chart-note">
        Grey: training data · dots: the 365 held-out days · line and band: this setup’s prediction. Drag across the chart to
        zoom in.{' '}
        {zoom && (
          <button className="link" onClick={() => setZoom(undefined)}>
            Reset zoom
          </button>
        )}
      </p>
    </div>
  )
}
