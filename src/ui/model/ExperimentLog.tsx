import { configKey } from '../../sim/config'
import type { ProphetConfig } from '../../sim/types'
import { describeConfig, MAX_EXPERIMENTS, type Experiment } from './experiments'

interface Props {
  log: Experiment[]
  current?: ProphetConfig
  onLoad: (c: ProphetConfig) => void
  onClear: () => void
}

export function ExperimentLog({ log, current, onLoad, onClear }: Props) {
  const days = current?.validation ? current.periods : undefined
  const comparable = log.filter((e) => e.config.periods === days)
  const best = comparable.length ? comparable.reduce((a, b) => (b.mae < a.mae ? b : a)) : undefined
  const currentKey = current && configKey(current)
  const mixed = new Set(log.map((e) => e.config.periods)).size > 1

  return (
    <details className="experiments card" open={log.length > 1}>
      <summary>
        <span className="section-title">Your experiments ({log.length})</span>
      </summary>
      {log.length === 0 ? (
        <p className="muted pad">Every model you fit in validation mode is added here (the last {MAX_EXPERIMENTS}).</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Settings</th>
                  <th className="num">Days</th>
                  <th className="num">MAE</th>
                  <th className="num">RMSE</th>
                  <th className="num">Event-days MAE</th>
                  <th className="num">Train MAE</th>
                  <th className="num">Params</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {log.map((e, i) => (
                  <tr key={e.key} className={(e === best ? 'best ' : '') + (e.key === currentKey ? 'current ' : '') + (e.config.periods !== days ? 'other-window' : '')}>
                    <td className="muted">{i + 1}</td>
                    <td className="settings-cell">{describeConfig(e.config)}</td>
                    <td className="num">{e.config.periods}</td>
                    <td className="num strong">{e.mae.toFixed(2)}</td>
                    <td className="num">{e.rmse.toFixed(2)}</td>
                    <td className="num">{e.eventMae?.toFixed(2) ?? '–'}</td>
                    <td className="num">{e.trainMae.toFixed(2)}</td>
                    <td className="num">{e.nParams}</td>
                    <td>
                      {e.key !== currentKey && (
                        <button className="btn small" onClick={() => onLoad(e.config)}>
                          Load
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted pad small">
            The best MAE is highlighted. Only compare rows with the same number of validation days
            {mixed ? ': rows with a different window are greyed out.' : '.'}{' '}
            <button className="link" onClick={onClear}>
              Clear
            </button>
          </p>
        </>
      )}
    </details>
  )
}
