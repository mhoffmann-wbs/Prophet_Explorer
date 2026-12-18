import type { ReactNode } from 'react'
import { term } from '../../content/glossary'
import type { FitResult } from '../../sim/types'
import { Help } from '../controls'
import { regressorCoefficient } from './derive'

export function MetricCards({ result: r }: { result: FitResult }) {
  const m = r.metrics
  if (r.config.validation) {
    return (
      <div className="metrics">
        <Card label="MAE" value={m.mae!.toFixed(2)} sub={`training: ${m.trainMae.toFixed(2)}`} help={term('mae')} primary />
        <Card label="RMSE" value={m.rmse!.toFixed(2)} sub={`training: ${m.trainRmse.toFixed(2)}`} help={term('rmse')} />
        <Card
          label="Event-days MAE"
          value={m.eventMae !== undefined ? m.eventMae.toFixed(2) : '–'}
          sub={m.eventDays ? `${m.eventDays} days around Super Bowl / Draft` : 'no event in the window'}
          help={term('eventMae')}
        />
        <Card label="Validation window" value={`${r.config.periods} days`} sub={`${r.ds[r.nTrain]} → ${r.ds[r.ds.length - 1]}`} help={term('validation')} />
      </div>
    )
  }
  const n = r.ds.length
  let peak = 0
  let peakAt = r.nTrain
  for (let i = r.nTrain; i < n; i++) if (r.yhat[i] > peak) [peak, peakAt] = [r.yhat[i], i]
  const last = r.trend[n - 1]
  const coef = regressorCoefficient(r)
  const mult = r.config.seasonalityMode === 'multiplicative'
  return (
    <div className="metrics">
      <Card label="Predicted peak" value={peak.toFixed(1)} sub={`on ${r.ds[peakAt]}`} help="The highest predicted value in the forecast horizon." primary />
      {r.config.growth === 'logistic' ? (
        <Card label="Saturation headroom" value={(r.config.cap - last).toFixed(1)} sub={`cap ${r.config.cap} − trend at the end`} help={term('cap')} />
      ) : (
        <Card
          label="YoY trend growth"
          value={n > 365 ? `${((last / r.trend[n - 366] - 1) * 100).toFixed(1)}%` : '–'}
          sub="trend: last day vs. one year earlier"
          help="How much the trend (without seasonality) grows over the last year of the forecast."
        />
      )}
      <Card
        label={`Season bonus (${mult ? 'multiplicative' : 'additive'})`}
        value={coef === undefined ? 'N/A' : mult ? `${coef >= 0 ? '+' : ''}${(coef * 100).toFixed(1)}%` : `${coef >= 0 ? '+' : ''}${coef.toFixed(1)}`}
        sub={coef === undefined ? 'season regressor is off' : 'per regular-season day'}
        help={term('regressor')}
      />
      <Card label="Forecast horizon" value={`${r.config.periods} days`} sub={`${r.ds[r.nTrain]} → ${r.ds[n - 1]}`} help={term('horizon')} />
    </div>
  )
}

function Card({ label, value, sub, help, primary }: { label: string; value: string; sub?: ReactNode; help?: ReactNode; primary?: boolean }) {
  return (
    <div className={'metric card' + (primary ? ' primary' : '')}>
      <div className="metric-label">
        {label}
        {help && <Help>{help}</Help>}
      </div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub muted">{sub}</div>}
    </div>
  )
}
