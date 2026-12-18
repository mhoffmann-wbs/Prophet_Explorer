// The Step-by-Step bar shown on top of every main view in presenter mode: where we are, what to say, what to look
// at, and ◀ ▶ (arrow keys, PageUp / PageDown from a clicker, Home / End).
import type { ReactNode } from 'react'
import { usePresenterKeys } from './keys'
import './present.css'

interface Props {
  /** 0-based step, or -1 before the first step. */
  index: number
  count: number
  /** Short name of the walk-through, e.g. "Build the model". */
  tour: string
  title?: ReactNode
  /** What the presenter says at this step. */
  say: ReactNode
  lookAt?: ReactNode
  /** Label in front of lookAt (default "Look at:"). */
  lookLabel?: string
  /** Live numbers for this step (e.g. MAE and its change). */
  stats?: ReactNode
  /** A remark under the text, e.g. that the settings were changed by hand since this step. */
  note?: ReactNode
  go: (index: number) => void
}

export function PresenterBar({ index, count, tour, title, say, lookAt, lookLabel = 'Look at:', stats, note, go }: Props) {
  const canPrev = index > 0
  const canNext = index < count - 1
  usePresenterKeys(true, {
    prev: () => canPrev && go(index - 1),
    next: () => canNext && go(index + 1),
    first: () => go(0),
    last: () => go(count - 1),
  })
  return (
    <section className="presenter-bar card" aria-label="Step-by-Step presenter">
      <button className="btn" onClick={() => go(index - 1)} disabled={!canPrev} aria-label="Previous step">
        ◀
      </button>
      <div className="presenter-body" aria-live="polite">
        <p className="presenter-step">
          {tour}
          {index >= 0 && (
            <>
              {' '}
              · step {index + 1} / {count}
            </>
          )}
          {title && <span className="presenter-title"> · {title}</span>}
        </p>
        <p className="presenter-say">{say}</p>
        {lookAt && (
          <div className="presenter-look">
            <b>{lookLabel}</b> {lookAt}
          </div>
        )}
        {note && <p className="presenter-note">{note}</p>}
      </div>
      {stats && <div className="presenter-stats">{stats}</div>}
      <button className="btn primary" onClick={() => go(index + 1)} disabled={!canNext} aria-label="Next step">
        ▶
      </button>
    </section>
  )
}

/** One live number in the bar, with its change against the previous step (lower is better). */
export function PresenterStat({ label, value, delta }: { label: string; value?: number; delta?: number }) {
  return (
    <div className="presenter-stat">
      <span className="muted small">{label}</span>
      <b>
        {value === undefined ? '…' : value.toFixed(2)}
        {delta !== undefined && Number.isFinite(delta) && (
          <span className={'delta ' + (Math.abs(delta) < 0.05 ? 'flat' : delta < 0 ? 'better' : 'worse')}>
            {' '}
            {delta < 0 ? '−' : '+'}
            {Math.abs(delta).toFixed(2)}
          </span>
        )}
      </b>
    </div>
  )
}
