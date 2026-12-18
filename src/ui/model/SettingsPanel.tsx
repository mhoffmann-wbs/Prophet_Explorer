import type { ReactNode } from 'react'
import { term } from '../../content/glossary'
import { configKey, DEFAULT_CONFIG } from '../../sim/config'
import { COUNTRIES, type Country, type ProphetConfig } from '../../sim/types'
import { matchSetup, SETUPS } from '../../sim/setups'
import { Check, Help, Segmented, Slider } from '../controls'
import { href } from '../routes'

export type Level = 'guided' | 'advanced'

const COUNTRY_NAMES: Record<Country, string> = {
  US: 'United States',
  CA: 'Canada',
  GB: 'United Kingdom',
  DE: 'Germany',
  FR: 'France',
  JP: 'Japan',
  AU: 'Australia',
}

interface Props {
  config: ProphetConfig
  setConfig: (c: ProphetConfig) => void
  level: Level
  setLevel: (l: Level) => void
  /** Prefix for element ids, when more than one panel is on the page (A/B compare). */
  idPrefix?: string
  /** Accessible name of the panel. */
  label?: string
}

const fmt = (digits: number) => (v: number) => v.toFixed(digits)
const prior = (v: number) => (v < 1 ? v.toPrecision(2) : v.toFixed(v < 10 ? 1 : 0))

/** All model settings, grouped like the original app; guided shows the beginner settings only. */
export function SettingsPanel({ config: c, setConfig, level, setLevel, idPrefix = '', label = 'Model settings' }: Props) {
  const adv = level === 'advanced'
  const set = (patch: Partial<ProphetConfig>) => setConfig({ ...c, ...patch })

  return (
    <aside className="settings card" aria-label={label}>
      <div className="settings-head">
        <h2>Settings</h2>
        <Segmented
          value={level}
          options={[
            ['guided', 'Guided'],
            ['advanced', 'Advanced'],
          ]}
          onChange={setLevel}
        />
      </div>

      {!adv && configKey(withDefaultAdvanced(c)) !== configKey(c) && (
        <p className="settings-note">
          Some advanced settings differ from their defaults and still apply.{' '}
          <button className="link" onClick={() => setConfig(withDefaultAdvanced(c))}>
            Reset them
          </button>
        </p>
      )}

      <div className="ctl">
        <div className="ctl-row">
          <label className="ctl-label" htmlFor={idPrefix + 'setup'}>
            Start from a setup
          </label>
          <Help>
            Nine ready-made setups, each adding one idea, from a bare trend to the full NFL calendar. Loading one replaces
            all settings. The <a href={href('setups')}>Setups page</a> scores all nine side by side.
          </Help>
        </div>
        <select
          id={idPrefix + 'setup'}
          value={matchSetup(c)?.id ?? ''}
          onChange={(e) => {
            const s = SETUPS.find((x) => x.id === e.target.value)
            if (s) setConfig(structuredClone(s.config))
          }}
        >
          <option value="" disabled>
            Your own settings
          </option>
          {SETUPS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.n}. {s.name}
            </option>
          ))}
        </select>
      </div>

      <Group n={1} title="Mode & horizon">
        <Check
          label="Validation mode"
          checked={c.validation}
          onChange={(validation) => set({ validation, periods: validation ? 365 : 730 })}
          help={
            <>
              {term('backtest')} Off: the model trains on all data and forecasts the future, where there is nothing to compare
              with.
            </>
          }
        />
        {c.validation ? (
          <Slider label="Validation days" value={c.periods} min={30} max={1095} step={5} format={(v) => `${v} days`} onChange={(periods) => set({ periods })} help={term('validation')} />
        ) : (
          <Slider label="Forecast days" value={c.periods} min={1} max={1825} step={1} format={(v) => `${v} days`} onChange={(periods) => set({ periods })} help={term('horizon')} />
        )}
      </Group>

      <Group n={2} title="Seasonality">
        {adv && (
          <Segmented
            label="Seasonality mode"
            value={c.seasonalityMode}
            options={[
              ['additive', 'Additive'],
              ['multiplicative', 'Multiplicative'],
            ]}
            onChange={(seasonalityMode) => set({ seasonalityMode })}
            help={term('seasonalityMode')}
          />
        )}
        <Check label="Yearly" checked={c.yearly.on} onChange={(on) => set({ yearly: { ...c.yearly, on } })} help={term('seasonality')} />
        {adv && (
          <Slider label="Yearly Fourier order" value={c.yearly.fourier} min={2} max={30} disabled={!c.yearly.on} onChange={(fourier) => set({ yearly: { ...c.yearly, fourier } })} help={term('fourierOrder')} />
        )}
        <Check label="Weekly" checked={c.weekly.on} onChange={(on) => set({ weekly: { ...c.weekly, on } })} help="The pattern within each week (game days!)." />
        {adv && (
          <Slider label="Weekly Fourier order" value={c.weekly.fourier} min={1} max={15} disabled={!c.weekly.on} onChange={(fourier) => set({ weekly: { ...c.weekly, fourier } })} help={term('fourierOrder')} />
        )}
      </Group>

      <Group n={3} title="Season logic">
        <Check
          label="Season regressor"
          checked={c.regressor.on}
          onChange={(on) => set({ regressor: { ...c.regressor, on } })}
          help={<>{term('regressor')} Here: 1 during the NFL regular season, 0 otherwise.</>}
        />
        {adv && c.regressor.on && (
          <Indent>
            <Slider
              label="Postseason value"
              value={c.regressor.postseason}
              min={0}
              max={2}
              step={0.1}
              format={fmt(1)}
              onChange={(postseason) => set({ regressor: { ...c.regressor, postseason } })}
              help="The regressor's value in the playoffs. Above 1: the playoffs count more than a regular-season day."
            />
            <Slider
              label="Preseason value"
              value={c.regressor.preseason}
              min={0}
              max={1}
              step={0.05}
              format={fmt(2)}
              onChange={(preseason) => set({ regressor: { ...c.regressor, preseason } })}
              help="The regressor's value in the August preseason. 0: treated like the off-season."
            />
          </Indent>
        )}
        {adv && c.weekly.on && (
          <>
            <Check
              label="Conditional weekly patterns"
              checked={c.weekly.conditional}
              onChange={(conditional) => set({ weekly: { ...c.weekly, conditional } })}
              help={<>{term('conditionalSeasonality')} The off-season pattern uses Fourier order 3.</>}
            />
            {c.weekly.conditional && (
              <Indent>
                <Check label="Own preseason pattern" checked={c.weekly.preseason} onChange={(preseason) => set({ weekly: { ...c.weekly, preseason } })} help="A separate weekly pattern for the August preseason, instead of the off-season one." />
                <Check
                  label="Own postseason pattern"
                  checked={c.weekly.postseason}
                  onChange={(postseason) => set({ weekly: { ...c.weekly, postseason } })}
                  help="A separate weekly pattern for the playoffs. The in-season pattern then covers the regular season only."
                />
              </Indent>
            )}
          </>
        )}
      </Group>

      <Group n={4} title="Holidays & events">
        <Check label="Model NFL Draft" checked={c.draft.on} onChange={(on) => set({ draft: { ...c.draft, on } })} help={term('holidayEffect')} />
        {adv && c.draft.on && (
          <Indent>
            <WindowSliders value={c.draft} max={7} onChange={(draft) => set({ draft })} />
          </Indent>
        )}
        <Check label="Model Super Bowls" checked={c.superBowl.on} onChange={(on) => set({ superBowl: { ...c.superBowl, on } })} help={term('holidayEffect')} />
        {adv && c.superBowl.on && (
          <Indent>
            <WindowSliders value={c.superBowl} max={14} onChange={(superBowl) => set({ superBowl })} />
          </Indent>
        )}
        {adv && (
          <div className="ctl">
            <div className="ctl-row">
              <label className="ctl-label" htmlFor={idPrefix + 'country'}>
                Public holidays
              </label>
              <Help>Adds the public holidays of one country (Prophet's built-in calendars), each with its own effect.</Help>
            </div>
            <select id={idPrefix + 'country'} value={c.countryHolidays ?? ''} onChange={(e) => set({ countryHolidays: (e.target.value || null) as Country | null })}>
              <option value="">None</option>
              {COUNTRIES.map((k) => (
                <option key={k} value={k}>
                  {COUNTRY_NAMES[k]}
                </option>
              ))}
            </select>
          </div>
        )}
      </Group>

      <Group n={5} title="Flexibility">
        <Slider label="Trend flexibility" value={c.changepointPriorScale} min={0.001} max={0.5} log format={fmt(3)} onChange={(changepointPriorScale) => set({ changepointPriorScale })} help={<>{term('changepoint')} {term('changepointPriorScale')}</>} />
        {adv && (
          <>
            <Slider label="Changepoint range" value={c.changepointRange} min={0.5} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(changepointRange) => set({ changepointRange })} help={term('changepointRange')} />
            <Slider label="Seasonality prior scale" value={c.seasonalityPriorScale} min={0.1} max={100} log format={prior} onChange={(seasonalityPriorScale) => set({ seasonalityPriorScale })} help={term('priorScale')} />
            {c.regressor.on && (
              <Slider label="Regressor prior scale" value={c.regressor.priorScale} min={0.1} max={100} log format={prior} onChange={(priorScale) => set({ regressor: { ...c.regressor, priorScale } })} help={term('priorScale')} />
            )}
            <Slider label="Holidays prior scale" value={c.holidaysPriorScale} min={0.01} max={100} log format={prior} onChange={(holidaysPriorScale) => set({ holidaysPriorScale })} help={term('priorScale')} />
          </>
        )}
      </Group>

      {adv && (
        <Group n={6} title="Growth">
          <Segmented
            value={c.growth}
            options={[
              ['linear', 'Linear'],
              ['logistic', 'Logistic'],
            ]}
            onChange={(growth) => set({ growth })}
            help={term('growth')}
          />
          {c.growth === 'logistic' && <Slider label="Cap" value={c.cap} min={100} max={500} step={5} format={fmt(0)} onChange={(cap) => set({ cap })} help={term('cap')} />}
        </Group>
      )}

      <button className="btn small reset" onClick={() => setConfig(DEFAULT_CONFIG)}>
        Reset to defaults
      </button>
    </aside>
  )
}

/** Keeps the guided settings and puts every advanced one back to its default. */
function withDefaultAdvanced(c: ProphetConfig): ProphetConfig {
  const d = DEFAULT_CONFIG
  return {
    ...d,
    validation: c.validation,
    periods: c.periods,
    yearly: { ...d.yearly, on: c.yearly.on },
    weekly: { ...d.weekly, on: c.weekly.on },
    regressor: { ...d.regressor, on: c.regressor.on },
    draft: { ...d.draft, on: c.draft.on },
    superBowl: { ...d.superBowl, on: c.superBowl.on },
    changepointPriorScale: c.changepointPriorScale,
  }
}

function Group({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3 className="section-title">
        {n}. {title}
      </h3>
      {children}
    </section>
  )
}

const Indent = ({ children }: { children: ReactNode }) => <div className="indent">{children}</div>

function WindowSliders({ value, max, onChange }: { value: ProphetConfig['draft']; max: number; onChange: (v: ProphetConfig['draft']) => void }) {
  const days = (v: number) => `${v} day${v === 1 ? '' : 's'}`
  return (
    <>
      <Slider label="Days before" value={value.lower} min={0} max={max} format={days} onChange={(lower) => onChange({ ...value, lower })} help={term('holidayWindow')} />
      <Slider label="Days after" value={value.upper} min={0} max={max} format={days} onChange={(upper) => onChange({ ...value, upper })} />
    </>
  )
}
