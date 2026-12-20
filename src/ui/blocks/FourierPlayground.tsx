import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { term } from '../../content/glossary'
import { harmonics } from '../../sim/inspect'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import { BarChart, LineChart } from '../charts/MiniCharts'
import { monthName } from '../charts/scale'
import { Slider } from '../controls'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'
import { SweepChart } from './SweepChart'
import { useSweep } from './useSweep'

const BASE = setupById('setup-2-yearly')!.config
const ORDERS = [1, 2, 3, 5, 10, 15, 20, 30]
const TEXT = BLOCKS.fourier.captions
/** The calendar year the curves are drawn for (any year gives the same curve; this one is in the training data). */
const YEAR = 2023
const DAYS = Array.from({ length: 365 }, (_, i) => Date.UTC(YEAR, 0, 1) / 86_400_000 + i)
const MONTH_TICKS = Array.from({ length: 12 }, (_, m) => ({ day: Date.UTC(YEAR, m, 15) / 86_400_000, label: monthName(m) }))

const points = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`

export function FourierPlayground() {
  const [order, setOrder] = useState(BASE.yearly.fourier)
  const [upTo, setUpTo] = useState(2)
  const k = Math.min(upTo, order)
  const config = useMemo(() => ({ ...BASE, yearly: { on: true, fourier: order } }), [order])
  const { result: r, pending, error } = useFit(config)
  const { result: base } = useFit(BASE)
  const sweep = useSweep(useMemo(() => ORDERS.map((fourier) => ({ ...BASE, yearly: { on: true, fourier } })), []))

  const waves = useMemo(() => (r ? harmonics(r, 'yearly', DAYS) : []), [r])
  const fittedOrder = waves.length
  const kk = Math.min(k, fittedOrder)
  const full = DAYS.map((_, i) => waves.reduce((s, w) => s + w.values[i], 0))
  const partial = DAYS.map((_, i) => waves.slice(0, kk).reduce((s, w) => s + w.values[i], 0))
  const explained = shareExplained(full, partial)

  const controls = (
    <>
      <Slider label="Fourier order" value={order} min={1} max={30} onChange={setOrder} help={term('fourierOrder')} />
      <Slider label="Show waves up to" value={k} min={1} max={order} format={(v) => `order ${v}`} onChange={setUpTo} />
      <p className="muted small">Changing the order refits the model. “Show waves up to” only changes the chart.</p>
    </>
  )

  return (
    <Playground
      id="fourier"
      python={prophetSnippet(config, 'fourier')}
      controls={controls}
      result={r}
      pending={pending}
      error={error}
      readouts={
        r && (
          <>
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={base && order !== BASE.yearly.fourier ? r.metrics.mae! - base.metrics.mae! : undefined} sub={`vs. order ${BASE.yearly.fourier}`} help={term('mae')} />
            <Readout label="Training MAE" value={r.metrics.trainMae.toFixed(2)} delta={base && order !== BASE.yearly.fourier ? r.metrics.trainMae - base.metrics.trainMae : undefined} sub={`vs. order ${BASE.yearly.fourier}`} />
            <Readout label="Yearly parameters" value={String(2 * order)} sub="one sine and one cosine height per order" />
            <Readout label={`First ${kk} wave${kk === 1 ? '' : 's'} explain`} value={`${Math.round(explained * 100)}%`} sub="of the yearly curve’s variation" />
          </>
        )
      }
    >
      {r && fittedOrder > 0 && (
        <div className="chart-grid">
          <ChartPanel title={<><span className="swatch comp-yearly" /> Adding up the waves</>} caption={TEXT.waves} wide>
            <LineChart
              days={DAYS}
              series={[
                { ys: full, className: 'stroke-yearly thick' },
                { ys: partial, className: 'stroke-forecast dashed-sum' },
                { ys: waves[kk - 1].values, className: 'stroke-thin' },
              ]}
              format={points}
              yTitle="points"
              height={300}
              xTicks={MONTH_TICKS}
            />
            <div className="mini-legend">
              <span>
                <span className="swatch comp-yearly" /> Full curve (order {fittedOrder})
              </span>
              <span>
                <span className="swatch key-forecast" /> Sum of waves 1–{kk}
              </span>
              <span>
                <span className="swatch key-thin" /> Wave {kk} on its own
              </span>
            </div>
          </ChartPanel>
          <ChartPanel title="Height of each wave" caption={TEXT.amplitude}>
            <BarChart
              categories={waves.map((w) => String(w.order))}
              titles={waves.map((w) => `Order ${w.order}: ${w.order} wave${w.order === 1 ? '' : 's'} per year`)}
              groups={[{ name: 'Height', values: waves.map((w) => w.amplitude), className: 'fill-yearly' }]}
              format={(v) => v.toFixed(1)}
              yTitle="points"
              highlight={kk - 1}
            />
          </ChartPanel>
          <ChartPanel title="Error by Fourier order" caption={TEXT.sweep}>
            <SweepChart values={ORDERS} labeled={[1, 3, 5, 10, 15, 20, 30]} results={sweep} current={order} format={String} />
          </ChartPanel>
        </div>
      )}
    </Playground>
  )
}

/** 1 − Var(full − partial) / Var(full): how much of the curve's variation the partial sum reproduces. */
function shareExplained(full: number[], partial: number[]): number {
  const mean = full.reduce((a, b) => a + b, 0) / full.length
  let total = 0
  let rest = 0
  full.forEach((v, i) => {
    total += (v - mean) ** 2
    rest += (v - partial[i]) ** 2
  })
  return total > 0 ? Math.max(0, 1 - rest / total) : 1
}
