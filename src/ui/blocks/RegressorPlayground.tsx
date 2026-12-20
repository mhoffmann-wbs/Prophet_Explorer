import { useMemo, useState } from 'react'
import { BLOCKS } from '../../content/blocks'
import { term } from '../../content/glossary'
import { REGRESSOR } from '../../sim/features'
import { phaseOf, type Phase } from '../../sim/nfl/calendar'
import { prophetSnippet } from '../../sim/python'
import { setupById } from '../../sim/setups'
import type { FitResult, ProphetConfig } from '../../sim/types'
import { LineChart } from '../charts/MiniCharts'
import { Check, Slider } from '../controls'
import { regressorCoefficient } from '../model/derive'
import { useFit } from '../model/state'
import { ChartPanel, Playground, Readout } from './BlocksPage'
import { useSweep } from './useSweep'

const BASE = setupById('setup-5-regressor')!.config
const TEXT = BLOCKS.regressor.captions
const SHOWN_DAYS = 730

const points = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`
const withYearly = (c: ProphetConfig, on: boolean): ProphetConfig => ({ ...c, yearly: { ...c.yearly, on } })
const withRegressor = (c: ProphetConfig, on: boolean): ProphetConfig => ({ ...c, regressor: { ...c.regressor, on } })

export function RegressorPlayground() {
  const [yearly, setYearly] = useState(true)
  const [pre, setPre] = useState(BASE.regressor.preseason)
  const [post, setPost] = useState(BASE.regressor.postseason)
  const [priorScale, setPriorScale] = useState(BASE.regressor.priorScale)
  // The regressor's settings, with and without yearly seasonality.
  const withReg = useMemo(() => ({ ...BASE, regressor: { on: true, preseason: pre, postseason: post, priorScale } }), [pre, post, priorScale])
  const config = useMemo(() => withYearly(withReg, yearly), [withReg, yearly])
  const noReg = useMemo(() => withRegressor(config, false), [config])
  const { result: r, pending, error } = useFit(config)
  const { result: without } = useFit(noReg)
  // The 2 × 2 table: yearly on/off × regressor on/off.
  const grid = useSweep(useMemo(() => [true, false].flatMap((y) => [false, true].map((reg) => withRegressor(withYearly(withReg, y), reg))), [withReg]))

  const controls = (
    <>
      <Check label="Yearly seasonality" checked={yearly} onChange={setYearly} help={term('seasonality')} />
      <Slider label="Preseason value" value={pre} min={0} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={setPre} help="The regressor’s value on preseason days (August). 0 treats them like the off-season, 1 like the regular season." />
      <Slider label="Postseason value" value={post} min={0} max={2} step={0.05} format={(v) => v.toFixed(2)} onChange={setPost} help="The regressor’s value in the playoffs (January to the Super Bowl). Above 1 says playoff days draw more interest than regular-season days." />
      <Slider label="Regressor prior scale" value={priorScale} min={0.01} max={10} log format={(v) => (v < 1 ? v.toPrecision(2) : v.toFixed(1))} onChange={setPriorScale} help={term('priorScale')} />
    </>
  )

  const coef = r && regressorCoefficient(r)
  const mult = r?.config.seasonalityMode === 'multiplicative'

  return (
    <Playground
      id="regressor"
      python={prophetSnippet(config, 'regressor')}
      controls={controls}
      result={r}
      pending={pending}
      error={error}
      readouts={
        r && (
          <>
            <Readout label="Validation MAE" value={r.metrics.mae!.toFixed(2)} delta={without ? r.metrics.mae! - without.metrics.mae! : undefined} sub="vs. the same model without the regressor" help={term('mae')} />
            <Readout label="Training MAE" value={r.metrics.trainMae.toFixed(2)} delta={without ? r.metrics.trainMae - without.metrics.trainMae : undefined} sub="vs. without the regressor" />
            <Readout
              label="Coefficient"
              value={coef === undefined ? '–' : mult ? `${(coef * 100).toFixed(1)}%` : points(coef)}
              sub={mult ? 'of the trend per regular-season day' : 'points per regular-season day'}
              help={term('regressor')}
            />
            <Readout label="Yearly seasonality" value={yearly ? 'on' : 'off'} sub={yearly ? 'knows the season already' : 'the regressor is the only season signal'} />
          </>
        )
      }
    >
      {r && (
        <div className="chart-grid">
          <ChartPanel title={<><span className="swatch comp-regressor" /> Regressor and yearly seasonality, last two years</>} caption={TEXT.signal} wide>
            <SignalChart r={r} />
          </ChartPanel>
          <section className="card chart-panel wide">
            <h3>The redundancy in four fits</h3>
            <GridTable grid={grid} yearly={yearly} />
            <p className="caption muted">
              Validation MAE of the same model with yearly seasonality and the regressor switched on and off (your regressor settings). The right column shows how much the regressor saves: almost nothing when yearly seasonality is on, a lot when it is off.
            </p>
          </section>
        </div>
      )}
    </Playground>
  )
}

const PHASE_CLASS: Partial<Record<Phase, string>> = { pre: 'phase-pre', regular: 'phase-regular', post: 'phase-post' }

function SignalChart({ r }: { r: FitResult }) {
  const from = Math.max(0, r.day.length - SHOWN_DAYS)
  const days = r.day.slice(from)
  // Runs of equal season phase, for the background.
  const runs: { phase: Phase; a: number; b: number }[] = []
  for (const d of days) {
    const p = phaseOf(d)
    const last = runs[runs.length - 1]
    if (last && last.phase === p) last.b = d
    else runs.push({ phase: p, a: d, b: d })
  }
  const series = [{ ys: r.components[REGRESSOR].slice(from), className: 'stroke-regressor' }]
  if (r.components.yearly) series.push({ ys: r.components.yearly.slice(from), className: 'stroke-yearly' })
  return (
    <>
      <LineChart
        days={days}
        series={series}
        format={points}
        yTitle="points"
        height={280}
        underlay={(x, box) => (
          <g>
            {runs.map((run) =>
              PHASE_CLASS[run.phase] ? (
                <rect key={run.a} className={PHASE_CLASS[run.phase]} x={x(run.a - 0.5)} y={box.top} width={Math.max(0, x(run.b + 0.5) - x(run.a - 0.5))} height={box.height - box.top - box.bottom} />
              ) : null,
            )}
          </g>
        )}
      />
      <div className="mini-legend">
        <span>
          <span className="swatch comp-regressor" /> Regressor contribution
        </span>
        {r.components.yearly && (
          <span>
            <span className="swatch comp-yearly" /> Yearly seasonality
          </span>
        )}
        <span>
          <span className="swatch key-pre" /> Preseason
        </span>
        <span>
          <span className="swatch key-regular" /> Regular season
        </span>
        <span>
          <span className="swatch key-post" /> Postseason
        </span>
      </div>
    </>
  )
}

function GridTable({ grid, yearly }: { grid: (FitResult | undefined)[]; yearly: boolean }) {
  const mae = (i: number) => grid[i]?.metrics.mae
  const fmt = (v?: number) => (v === undefined ? '…' : v.toFixed(2))
  const rows = [
    { label: 'Yearly seasonality on', without: mae(0), with: mae(1), current: yearly },
    { label: 'Yearly seasonality off', without: mae(2), with: mae(3), current: !yearly },
  ]
  return (
    <div className="table-wrap">
      <table className="table grid-table">
        <thead>
          <tr>
            <th />
            <th className="num">Without regressor</th>
            <th className="num">With regressor</th>
            <th className="num">The regressor saves</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className={row.current ? 'current' : ''}>
              <td className="strong">{row.label}</td>
              <td className="num">{fmt(row.without)}</td>
              <td className="num">{fmt(row.with)}</td>
              <td className="num strong">{row.with === undefined || row.without === undefined ? '…' : (row.without - row.with).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
