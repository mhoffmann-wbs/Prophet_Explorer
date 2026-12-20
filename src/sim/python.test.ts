import { describe, expect, it } from 'vitest'
import { FIXTURES } from './__fixtures__'
import { dataPython, prophetPython, pyFloat } from './python'
import { SETUPS } from './setups'
import type { ProphetConfig } from './types'

// The snippets can't run in CI (no Prophet here). They were run by hand with Prophet 1.6.0 and reproduced every
// fixture's training, validation and event-days MAE to two decimals. These tests pin the model layout to the fixtures.

const added = (code: string) => [...code.matchAll(/add_seasonality\("(\w+)"/g)].map((m) => m[1]).sort()

describe('prophetPython', () => {
  for (const f of Object.values(FIXTURES)) {
    it(`builds the same model as export_reference.py for ${f.id}`, () => {
      const c = f.config as unknown as ProphetConfig
      const code = prophetPython(c)
      const holidays = new Set(f.trainHolidays)
      const seasonal = [...new Set(f.params.betaNames.filter((n) => n.includes('_delim_')).map((n) => n.split('_delim_')[0]))].filter((n) => !holidays.has(n))
      expect(added(code)).toEqual(seasonal.sort())
      expect(code).toContain(`changepoint_prior_scale=${pyFloat(c.changepointPriorScale)},`)
      expect(code).toContain(`changepoint_range=${pyFloat(c.changepointRange)},`)
      expect(code).toContain(`seasonality_mode="${c.seasonalityMode}"`)
      expect(code).toContain(`growth="${c.growth}"`)
      expect(code.includes('add_regressor("nfl_season_regressor"')).toBe('nfl_season_regressor' in f.scaling.regressor)
      expect(code.includes('"holiday": "superbowl"')).toBe(holidays.has('superbowl'))
      expect(code.includes('"holiday": "nfl_draft"')).toBe(holidays.has('nfl_draft'))
      expect(code.includes('add_country_holidays')).toBe(c.countryHolidays !== null)
      expect(code.includes('Validation MAE')).toBe(c.validation)
      expect(code).toContain(`make_future_dataframe(periods=${c.periods})`)
    })
  }

  it('only defines add_features when the model needs extra columns', () => {
    expect(prophetPython(SETUPS[1].config)).not.toContain('add_features')
    expect(prophetPython(FIXTURES['setup-6-conditional-weekly'].config as unknown as ProphetConfig)).toContain('def add_features')
  })

  it('adds the inspection lines of each building block', () => {
    const c = FIXTURES['setup-5-regressor'].config as unknown as ProphetConfig
    expect(prophetPython(c, 'changepoints')).toContain('add_changepoints_to_plot(fig.gca(), m, fc)')
    expect(prophetPython(c, 'fourier')).toContain('plot_seasonality(m, "yearly")')
    expect(prophetPython(c, 'events')).toContain('range(-1, 2)')
    expect(prophetPython(c, 'regressor')).toContain('regressor_coefficients(m)')
  })

  it('writes floats as Python floats without slider noise', () => {
    expect(pyFloat(10)).toBe('10.0')
    expect(pyFloat(0.8200000000000001)).toBe('0.82')
    expect(pyFloat(0.001)).toBe('0.001')
  })
})

describe('dataPython', () => {
  const base = { tab: 'series' as const, from: '2022-01-01', to: '2024-12-31', res: 'daily' as const, phases: false, events: false, yoyRes: 'weekly' as const, highlight: [] }
  it('follows the series view', () => {
    expect(dataPython(base)).not.toContain('resample')
    expect(dataPython({ ...base, res: 'weekly' })).toContain('resample("W-MON", label="left", closed="left")')
    expect(dataPython({ ...base, res: 'monthly' })).toContain('resample("MS")')
    expect(dataPython({ ...base, phases: true })).toContain('axvspan')
    expect(dataPython({ ...base, events: true })).toContain('axvline')
  })
  it('follows the year-over-year view', () => {
    const code = dataPython({ ...base, tab: 'yoy', highlight: ['2023/24'] })
    expect(code).toContain('// 7')
    expect(code).toContain('highlight = ["2023/24"]')
    expect(dataPython({ ...base, tab: 'yoy', yoyRes: 'monthly' })).toContain('% 12')
  })
})
