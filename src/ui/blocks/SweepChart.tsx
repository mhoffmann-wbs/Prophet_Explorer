import type { FitResult } from '../../sim/types'
import { LineChart } from '../charts/MiniCharts'

interface Props {
  /** The swept setting's values, ascending. */
  values: number[]
  results: (FitResult | undefined)[]
  /** The current value of the setting (marked on the x axis). */
  current: number
  /** Log x axis, for settings that span orders of magnitude. */
  log?: boolean
  format: (v: number) => string
  /** Values that get an x label (default: all); the others still get a point. */
  labeled?: number[]
}

/** Validation and training MAE across a parameter sweep. */
export function SweepChart({ values, results, current, log, format, labeled = values }: Props) {
  const done = results.filter(Boolean).length
  if (done < 2) {
    return (
      <p className="muted off-note">
        <span className="spinner inline" /> Fitting {values.length} models ({done} done)…
      </p>
    )
  }
  const pos = (v: number) => (log ? Math.log10(v) : v)
  const xs = values.map(pos)
  const val = results.map((r) => r?.metrics.mae ?? NaN)
  const train = results.map((r) => r?.metrics.trainMae ?? NaN)
  const ticks = labeled.map((v) => ({ day: pos(v), label: format(v) }))
  return (
    <>
      <LineChart
        days={xs}
        series={[
          { ys: val, className: 'stroke-forecast' },
          { ys: train, className: 'stroke-actual' },
        ]}
        format={(v) => v.toFixed(2)}
        yTitle="MAE"
        zero={false}
        xTicks={ticks}
        overlay={(x, box, y) => (
          <g>
            <line className="now-marker" x1={x(pos(current))} x2={x(pos(current))} y1={box.top} y2={box.height - box.bottom} />
            {xs.map((v, i) => (
              <g key={i}>
                {Number.isFinite(val[i]) && <circle className="stroke-forecast" cx={x(v)} cy={y(val[i])} r={3} />}
                {Number.isFinite(train[i]) && <circle className="stroke-actual" cx={x(v)} cy={y(train[i])} r={3} />}
              </g>
            ))}
          </g>
        )}
      />
      <div className="mini-legend">
        <span>
          <span className="swatch key-forecast" /> Validation MAE
        </span>
        <span>
          <span className="swatch key-actual" /> Training MAE
        </span>
        <span>
          <span className="swatch key-now" /> Your setting
        </span>
        {done < values.length && <span className="muted">fitting {values.length - done} more…</span>}
      </div>
    </>
  )
}
