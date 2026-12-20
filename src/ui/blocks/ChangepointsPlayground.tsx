import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { term } from '../../content/glossary'
import { changepointRangeEnd, changepointRates } from '../../sim/inspect'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import type { FitResult } from '../../sim/types'
import { BarChart, LineChart } from '../charts/MiniCharts'
import { Slider } from '../controls'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'
import { SweepChart } from './SweepChart'
import { useSweep } from './useSweep'

const BASE = setupById('setup-4-events')!.config
const FLEX = [0.001, 0.003, 0.01, 0.03, 0.05, 0.1, 0.2, 0.5]
/** A changepoint counts as "in use" when it changes the slope by at least this much (points per year). */
const IN_USE = 0.1
const TEXT = BLOCKS.changepoints.captions

const perYear = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}/yr`
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthYear = (ds: string) => `${MONTHS[Number(ds.slice(5, 7)) - 1]} ${ds.slice(0, 4)}`

export function ChangepointsPlayground() {
  const [flex, setFlex] = useState(BASE.changepointPriorScale)
  const [range, setRange] = useState(BASE.changepointRange)
  const config = useMemo(() => ({ ...BASE, changepointPriorScale: flex, changepointRange: range }), [flex, range])
  const { result: r, pending, error } = useFit(config)
  const { result: base } = useFit(BASE)
  const sweepConfigs = useMemo(() => FLEX.map((changepointPriorScale) => ({ ...BASE, changepointPriorScale, changepointRange: range })), [range])
  const sweep = useSweep(sweepConfigs)
  const isBase = flex === BASE.changepointPriorScale && range === BASE.changepointRange

  const controls = (
    <>
      <Slider label="Trend flexibility" value={flex} min={0.001} max={0.5} log format={(v) => v.toFixed(3)} onChange={setFlex} help={term('changepointPriorScale')} />
      <Slider label="Changepoint range" value={range} min={0.5} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={setRange} help={term('changepointRange')} />
      <button
        className="btn small"
        disabled={isBase}
        onClick={() => {
          setFlex(BASE.changepointPriorScale)
          setRange(BASE.changepointRange)
        }}
      >
        Back to the defaults
      </button>
    </>
  )

  const rates = r && changepointRates(r)
  const inUse = rates?.changepoints.filter((c) => Math.abs(c.change) >= IN_USE).length ?? 0
  const last = rates?.changepoints[rates.changepoints.length - 1]?.slope ?? rates?.start

  return (
    <Playground
      id="changepoints"
      python={prophetSnippet(config, 'changepoints')}
      controls={controls}
      result={r}
      pending={pending}
      error={error}
      readouts={
        r &&
        rates && (
          <>
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={base && !isBase ? r.metrics.mae! - base.metrics.mae! : undefined} sub="vs. the defaults" help={term('mae')} />
            <Readout label="Training MAE" value={r.metrics.trainMae.toFixed(2)} delta={base && !isBase ? r.metrics.trainMae - base.metrics.trainMae : undefined} sub="vs. the defaults" />
            <Readout label="Changepoints in use" value={`${inUse} of ${rates.changepoints.length}`} sub={`slope change ≥ ${IN_USE} points/yr`} help={term('changepoint')} />
            <Readout label="Slope carried into the forecast" value={`${perYear(last ?? 0)}`} sub="points per year after the last changepoint" />
          </>
        )
      }
    >
      {r && rates && (
        <div className="chart-grid">
          <ChartPanel title={<><span className="swatch comp-trend" /> Trend and changepoints</>} caption={TEXT.trend} wide>
            <TrendChart r={r} base={isBase ? undefined : base} />
          </ChartPanel>
          <ChartPanel title="Slope change at each potential changepoint" caption={TEXT.changes}>
            <BarChart
              categories={rates.changepoints.map((c) => monthYear(c.ds))}
              titles={rates.changepoints.map((c) => `Changepoint ${c.ds}: slope ${perYear(c.slope)} from here`)}
              groups={[{ name: 'Slope change', values: rates.changepoints.map((c) => c.change), className: 'fill-trend' }]}
              format={perYear}
              yTitle="points / year"
            />
          </ChartPanel>
          <ChartPanel title="Error by flexibility" caption={TEXT.sweep}>
            <SweepChart values={FLEX} labeled={[0.001, 0.003, 0.01, 0.05, 0.1, 0.5]} results={sweep} current={flex} log format={(v) => String(v)} />
          </ChartPanel>
        </div>
      )}
    </Playground>
  )
}

/** Centered 365-day mean of the observed values: the data's level without the season. */
function yearlyMean(y: number[]): number[] {
  const half = 182
  const sum = [0]
  const cnt = [0]
  for (const v of y) {
    sum.push(sum[sum.length - 1] + (Number.isFinite(v) ? v : 0))
    cnt.push(cnt[cnt.length - 1] + (Number.isFinite(v) ? 1 : 0))
  }
  return y.map((_, i) => {
    const a = i - half
    const b = i + half + 1
    if (a < 0 || b > y.length) return NaN
    const n = cnt[b] - cnt[a]
    return n > 300 ? (sum[b] - sum[a]) / n : NaN
  })
}

function TrendChart({ r, base }: { r: FitResult; base?: FitResult }) {
  const level = useMemo(() => yearlyMean(r.y), [r.y])
  const rangeEnd = changepointRangeEnd(r)
  const lastTrain = r.day[r.nTrain - 1]
  const rates = changepointRates(r).changepoints
  const series = [
    { ys: r.trend, className: 'stroke-trend', to: r.nTrain },
    { ys: r.trend, className: 'stroke-trend', from: r.nTrain - 1, dashed: true },
    { ys: level, className: 'stroke-actual' },
  ]
  if (base) series.push({ ys: base.trend, className: 'stroke-faint' })
  return (
    <>
      <LineChart
        days={r.day}
        series={series}
        format={(v) => v.toFixed(1)}
        yTitle="points"
        height={300}
        zero={false}
        marker={{ day: r.day[r.nTrain], label: 'validation' }}
        underlay={(x, box) => (
          <g>
            <rect className="no-cp" x={x(rangeEnd)} y={box.top} width={Math.max(0, x(lastTrain) - x(rangeEnd))} height={box.height - box.top - box.bottom} />
            <text className="no-cp-label" x={x(rangeEnd) + 4} y={box.height - box.bottom - 6}>
              no changepoints
            </text>
          </g>
        )}
        overlay={(x, box) => (
          <g>
            {rates.map((c) => (
              <line
                key={c.ds}
                className={Math.abs(c.change) >= IN_USE ? 'cp-used' : 'cp-candidate'}
                x1={x(c.day)}
                x2={x(c.day)}
                y1={box.top}
                y2={box.height - box.bottom}
              >
                <title>
                  {c.ds}: slope change {perYear(c.change)}
                </title>
              </line>
            ))}
          </g>
        )}
      />
      <div className="mini-legend">
        <span>
          <span className="swatch comp-trend" /> Trend
        </span>
        <span>
          <span className="swatch key-actual" /> 365-day average of the data
        </span>
        {base && (
          <span>
            <span className="swatch key-faint" /> Trend with the defaults
          </span>
        )}
        <span>
          <span className="swatch key-cp" /> Changepoint in use
        </span>
      </div>
    </>
  )
}
