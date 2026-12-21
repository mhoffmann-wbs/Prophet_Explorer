import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { term } from '../../content/glossary'
import { harmonics } from '../../sim/inspect'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import type { ProphetConfig } from '../../sim/types'
import { BarChart, LineChart } from '../charts/MiniCharts'
import { monthName } from '../charts/scale'
import { Segmented, Slider } from '../controls'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'
import { SweepChart } from './SweepChart'
import { useSweep } from './useSweep'

const TEXT = BLOCKS.fourier.captions
/** The calendar year the yearly curve is drawn for (any year gives the same curve; this one is in the training data). */
const YEAR = 2023
/** A Monday in the training data: the weekly curve is drawn from here to the Sunday, every hour. */
const MONDAY = Date.UTC(2023, 0, 2) / 86_400_000
const HOURS = 24
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type Mode = 'yearly' | 'weekly'

interface ModeSpec {
  label: string
  base: ProphetConfig
  /** The swept orders. Weekly stops at 6: from order 7 on, a wave is constant on whole days and only shifts the curve. */
  orders: number[]
  labeled: number[]
  max: number
  order: (c: ProphetConfig) => number
  withOrder: (c: ProphetConfig, fourier: number) => ProphetConfig
  /** Where the curve is drawn, and which of those points are days the model actually uses. */
  days: number[]
  modelDays: number[]
  ticks: { day: number; label: string }[]
  period: string
  captions: { waves: string; amplitude: string; sweep: string }
}

const yearlyDays = Array.from({ length: 365 }, (_, i) => Date.UTC(YEAR, 0, 1) / 86_400_000 + i)
const weeklyDays = Array.from({ length: 6 * HOURS + 1 }, (_, i) => MONDAY + i / HOURS)

const MODES: Record<Mode, ModeSpec> = {
  yearly: {
    label: 'Yearly',
    base: setupById('setup-2-yearly')!.config,
    orders: [1, 2, 3, 5, 10, 15, 20, 30],
    labeled: [1, 3, 5, 10, 15, 20, 30],
    max: 30,
    order: (c) => c.yearly.fourier,
    withOrder: (c, fourier) => ({ ...c, yearly: { on: true, fourier } }),
    days: yearlyDays,
    modelDays: yearlyDays.map((_, i) => i),
    ticks: Array.from({ length: 12 }, (_, m) => ({ day: Date.UTC(YEAR, m, 15) / 86_400_000, label: monthName(m) })),
    period: 'year',
    captions: { waves: TEXT.waves, amplitude: TEXT.amplitude, sweep: TEXT.sweep },
  },
  weekly: {
    label: 'Weekly',
    base: setupById('setup-3-weekly')!.config,
    orders: [1, 2, 3, 4, 5, 6],
    labeled: [1, 2, 3, 4, 5, 6],
    max: 6,
    order: (c) => c.weekly.fourier,
    withOrder: (c, fourier) => ({ ...c, weekly: { ...c.weekly, on: true, fourier } }),
    days: weeklyDays,
    modelDays: WEEKDAYS.map((_, k) => k * HOURS),
    ticks: WEEKDAYS.map((label, k) => ({ day: MONDAY + k, label })),
    period: 'week',
    captions: { waves: TEXT.wavesWeekly, amplitude: TEXT.amplitudeWeekly, sweep: TEXT.sweepWeekly },
  },
}

const points = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`

export function FourierPlayground() {
  const [mode, setMode] = useState<Mode>('yearly')
  const [orders, setOrders] = useState<Record<Mode, number>>({ yearly: MODES.yearly.order(MODES.yearly.base), weekly: MODES.weekly.order(MODES.weekly.base) })
  const [upTo, setUpTo] = useState(2)
  const spec = MODES[mode]
  const order = orders[mode]
  const baseOrder = spec.order(spec.base)
  const k = Math.min(upTo, order)
  const config = useMemo(() => spec.withOrder(spec.base, order), [spec, order])
  const { result: r, pending, error } = useFit(config)
  const { result: base } = useFit(spec.base)
  const sweep = useSweep(useMemo(() => spec.orders.map((o) => spec.withOrder(spec.base, o)), [spec]))

  const waves = useMemo(() => (r ? harmonics(r, mode, spec.days) : []), [r, mode, spec])
  const fittedOrder = waves.length
  const kk = Math.min(k, fittedOrder)
  const full = spec.days.map((_, i) => waves.reduce((s, w) => s + w.values[i], 0))
  const partial = spec.days.map((_, i) => waves.slice(0, kk).reduce((s, w) => s + w.values[i], 0))
  const explained = shareExplained(
    spec.modelDays.map((i) => full[i]),
    spec.modelDays.map((i) => partial[i]),
  )
  const swatch = `swatch comp-${mode}`

  const controls = (
    <>
      <Segmented
        label="Seasonality"
        value={mode}
        options={[
          ['yearly', 'Yearly'],
          ['weekly', 'Weekly'],
        ]}
        onChange={setMode}
      />
      <Slider label={`${spec.label} Fourier order`} value={order} min={1} max={spec.max} onChange={(o) => setOrders({ ...orders, [mode]: o })} help={term('fourierOrder')} />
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
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={base && order !== baseOrder ? r.metrics.mae! - base.metrics.mae! : undefined} sub={`vs. order ${baseOrder}`} help={term('mae')} />
            <Readout label="Training MAE" value={r.metrics.trainMae.toFixed(2)} delta={base && order !== baseOrder ? r.metrics.trainMae - base.metrics.trainMae : undefined} sub={`vs. order ${baseOrder}`} />
            <Readout label={`${spec.label} parameters`} value={String(2 * order)} sub="one sine and one cosine height per order" />
            <Readout
              label={`First ${kk} wave${kk === 1 ? '' : 's'} explain`}
              value={`${Math.round(explained * 100)}%`}
              sub={mode === 'weekly' ? 'of the weekly curve’s variation over the 7 days' : 'of the yearly curve’s variation'}
            />
          </>
        )
      }
    >
      {r && fittedOrder > 0 && (
        <div className="chart-grid">
          <ChartPanel title={<><span className={swatch} /> Adding up the waves</>} caption={spec.captions.waves} wide>
            <LineChart
              days={spec.days}
              series={[
                { ys: full, className: `stroke-${mode} thick` },
                { ys: partial, className: 'stroke-forecast dashed-sum' },
                { ys: waves[kk - 1].values, className: 'stroke-thin' },
              ]}
              format={points}
              yTitle="points"
              height={300}
              xTicks={spec.ticks}
              overlay={
                mode === 'weekly'
                  ? (x, _box, y) => (
                      <g>
                        {spec.modelDays.map((i, d) => (
                          <circle key={i} className={`stroke-${mode}`} cx={x(spec.days[i])} cy={y(full[i])} r={4}>
                            <title>
                              {WEEKDAYS[d]}: {points(full[i])}
                            </title>
                          </circle>
                        ))}
                      </g>
                    )
                  : undefined
              }
            />
            <div className="mini-legend">
              <span>
                <span className={swatch} /> Full curve (order {fittedOrder})
              </span>
              <span>
                <span className="swatch key-forecast" /> Sum of waves 1–{kk}
              </span>
              <span>
                <span className="swatch key-thin" /> Wave {kk} on its own
              </span>
            </div>
          </ChartPanel>
          <ChartPanel title="Height of each wave" caption={spec.captions.amplitude}>
            <BarChart
              categories={waves.map((w) => String(w.order))}
              titles={waves.map((w) => `Order ${w.order}: ${w.order} wave${w.order === 1 ? '' : 's'} per ${spec.period}`)}
              groups={[{ name: 'Height', values: waves.map((w) => w.amplitude), className: `fill-${mode}` }]}
              format={(v) => v.toFixed(1)}
              yTitle="points"
              highlight={kk - 1}
            />
          </ChartPanel>
          <ChartPanel title="Error by Fourier order" caption={spec.captions.sweep}>
            <SweepChart values={spec.orders} labeled={spec.labeled} results={sweep} current={order} format={String} />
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
    rest += (v - partial[i]) * (v - partial[i])
  })
  return total > 0 ? Math.max(0, 1 - rest / total) : 1
}
