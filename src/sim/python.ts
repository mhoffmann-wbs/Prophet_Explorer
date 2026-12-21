// Python snippets for the "Show the Python code" panels: the current settings as a script for the real Prophet
// library. The model part mirrors build_model() in scripts/export_reference.py (python.test.ts checks this against
// the fixtures), the data part mirrors the helpers in explore.ts. Pure string building, no React.
import type { Resolution } from './explore'
import type { ProphetConfig } from './types'

/** The repo's data files (public), so a snippet runs anywhere without a download step. */
export const DATA_URL = 'https://raw.githubusercontent.com/mhoffmann-wbs/Prophet_Explorer/main/src/data/'

/** Extra lines for a building-block playground: the inspection that playground is about. */
export type PythonFocus = 'changepoints' | 'fourier' | 'events' | 'holidays' | 'regressor'

/** Python literal for a float setting: 10 → 10.0, slider noise like 0.8200000000000001 → 0.82. */
export const pyFloat = (v: number): string => {
  const x = Number(v.toPrecision(10))
  return Number.isInteger(x) ? x.toFixed(1) : String(x)
}

const HEADER = `# Run locally (Prophet does not run in the browser):
#   pip install prophet pandas matplotlib`

const LOAD = `DATA = "${DATA_URL}"
df = pd.read_csv(DATA + "nfl_daily_trends.csv", parse_dates=["ds"])  # daily search interest for "NFL", 0-100
seasons = json.load(urlopen(DATA + "nfl_schedule.json"))["seasons"]   # NFL calendar: phases, Super Bowl, Draft`

/** One step of a snippet: a cell in the notebook, a paragraph in the script. */
export interface PyCell {
  title: string
  code: string
}

/** A snippet's steps plus what a script or notebook needs around them. */
export interface PySnippet {
  /** Comment on top of the script: how to run it. */
  header: string
  /** For the notebook's install cell. */
  packages: string
  cells: PyCell[]
}

/** The cells joined into one script under the header comment (a function definition gets PEP 8's blank lines). */
export function toScript({ header, cells }: PySnippet): string {
  return header + '\n\n' + cells.map((c) => (c.code.startsWith('def ') ? `\n${c.code}\n` : c.code)).join('\n\n') + '\n'
}

export const prophetSnippet = (c: ProphetConfig, focus?: PythonFocus): PySnippet => ({ header: HEADER, packages: 'prophet pandas matplotlib', cells: prophetCells(c, focus) })

/** A script that fits `c` with Prophet, prints the app's metrics and plots the forecast and its components. */
export const prophetPython = (c: ProphetConfig, focus?: PythonFocus): string => toScript(prophetSnippet(c, focus))

/** The same steps as notebook cells. */
export function prophetCells(c: ProphetConfig, focus?: PythonFocus): PyCell[] {
  const w = c.weekly
  const conditional = w.on && w.conditional
  const phases = conditional || c.regressor.on
  const logistic = c.growth === 'logistic'
  const features = phases || logistic
  const events = [
    c.superBowl.on && { name: 'superbowl', list: 'sb_dates', key: 'superBowl', ...c.superBowl },
    c.draft.on && { name: 'nfl_draft', list: 'draft_dates', key: 'draft', ...c.draft },
  ].filter((e) => !!e)
  const sp = pyFloat(c.seasonalityPriorScale)
  const n = c.periods
  const out: PyCell[] = []
  const section = (title: string, ...lines: string[]) => out.push({ title, code: lines.join('\n') })

  const imports = ['import json', 'from urllib.request import urlopen', '', 'import matplotlib.pyplot as plt', 'import numpy as np', 'import pandas as pd', 'from prophet import Prophet']
  if (focus === 'changepoints') imports.push('from prophet.plot import add_changepoints_to_plot')
  if (focus === 'fourier') imports.push('from prophet.plot import plot_seasonality')
  if (focus === 'regressor' && c.regressor.on) imports.push('from prophet.utilities import regressor_coefficients')
  section('Imports', ...imports)
  section('Load the data', LOAD)

  if (features) {
    const lines = ['def add_features(frame):', '    """Adds the columns the model reads besides ds and y."""', '    frame = frame.copy()']
    if (phases)
      lines.push(
        '    ds = frame["ds"]',
        '    pre, reg, post = (np.zeros(len(frame), bool) for _ in range(3))',
        '    for s in seasons:',
        '        pre |= ((ds >= s["preseason"]) & (ds < s["regular"])).to_numpy()',
        '        reg |= ((ds >= s["regular"]) & (ds < s["postseason"])).to_numpy()',
        '        post |= ((ds >= s["postseason"]) & (ds <= s["superBowl"])).to_numpy()',
        '    # After the last Super Bowl in the calendar the phases follow the month: Aug pre, Sep-Dec regular, Jan-Feb post.',
        '    future = (ds > seasons[-1]["superBowl"]).to_numpy()',
        '    month = ds.dt.month.to_numpy()',
        '    pre[future] = month[future] == 8',
        '    reg[future] = month[future] >= 9',
        '    post[future] = month[future] <= 2',
      )
    if (conditional)
      lines.push(
        '    # Condition columns (True/False per day) for the season-dependent weekly patterns',
        '    frame["pre_season"], frame["reg_season"], frame["post_season"] = pre, reg, post',
        '    frame["on_season"] = reg | post',
        '    frame["off_season"] = ~(pre | reg | post)',
      )
    if (c.regressor.on)
      lines.push(
        `    # NFL season regressor: 1 in the regular season, ${pyFloat(c.regressor.postseason)} in the postseason, ${pyFloat(c.regressor.preseason)} in the preseason, else 0`,
        `    frame["nfl_season_regressor"] = np.select([reg, post, pre], [1.0, ${pyFloat(c.regressor.postseason)}, ${pyFloat(c.regressor.preseason)}], 0.0)`,
      )
    if (logistic) lines.push(`    frame["cap"] = ${pyFloat(c.cap)}  # logistic growth saturates between floor and cap`, '    frame["floor"] = 0.0')
    lines.push('    return frame')
    section('Extra columns', ...lines)
  }

  if (events.length) {
    const lines = ['# Events as Prophet holidays: one effect per day of the window, learned from every year']
    for (const e of events) lines.push(`${e.list} = pd.to_datetime([s["${e.key}"] for s in seasons])`)
    lines.push('holidays = pd.concat([')
    for (const e of events) lines.push(`    pd.DataFrame({"holiday": "${e.name}", "ds": ${e.list}, "lower_window": ${-e.lower}, "upper_window": ${e.upper}}),`)
    lines.push('], ignore_index=True)')
    section('Events', ...lines)
  }

  const model = [
    'm = Prophet(',
    `    growth="${c.growth}",`,
    '    yearly_seasonality=False,  # the seasonalities are added below with their own settings',
    '    weekly_seasonality=False,',
    '    daily_seasonality=False,',
  ]
  if (events.length) model.push('    holidays=holidays,')
  model.push(
    `    changepoint_prior_scale=${pyFloat(c.changepointPriorScale)},  # trend flexibility`,
    `    changepoint_range=${pyFloat(c.changepointRange)},  # changepoints only in the first ${Math.round(c.changepointRange * 100)}% of the history`,
    `    seasonality_mode="${c.seasonalityMode}",`,
    `    holidays_prior_scale=${pyFloat(c.holidaysPriorScale)},`,
    ')',
  )
  if (c.countryHolidays) model.push(`m.add_country_holidays(country_name="${c.countryHolidays}")`)
  if (c.regressor.on) model.push(`m.add_regressor("nfl_season_regressor", mode="${c.seasonalityMode}", prior_scale=${pyFloat(c.regressor.priorScale)})`)
  if (c.yearly.on) model.push(`m.add_seasonality("yearly", period=365.25, fourier_order=${c.yearly.fourier}, prior_scale=${sp})`)
  if (w.on && !conditional) model.push(`m.add_seasonality("weekly", period=7, fourier_order=${w.fourier}, prior_scale=${sp})`)
  if (conditional) {
    model.push('# One weekly pattern per NFL phase: each is only active on the days its condition column is True')
    const add = (name: string, cond: string, order: number) => model.push(`m.add_seasonality("${name}", period=7, fourier_order=${order}, prior_scale=${sp}, condition_name="${cond}")`)
    add('weekly_on_season', w.postseason ? 'reg_season' : 'on_season', w.fourier)
    if (w.preseason) add('weekly_pre_season', 'pre_season', w.fourier)
    if (w.postseason) add('weekly_post_season', 'post_season', w.fourier)
    add('weekly_off_season', 'off_season', 3)
  }
  section('The model', ...model)

  const prep = (frame: string) => (features ? `add_features(${frame})` : frame)
  if (c.validation)
    section(
      'Fit and predict',
      `# Validation: hold back the last ${n} days, fit on the rest and predict the held-back days`,
      `train, test = df.iloc[:-${n}], df.iloc[-${n}:]`,
      `m.fit(${prep('train')})`,
      `future = ${prep(`m.make_future_dataframe(periods=${n})`)}`,
      'np.random.seed(0)  # the uncertainty band is simulated',
      'fc = m.predict(future)',
    )
  else
    section(
      'Fit and predict',
      `# Forecast: fit on all the data and predict the next ${n} days`,
      `m.fit(${prep('df')})`,
      `future = ${prep(`m.make_future_dataframe(periods=${n})`)}`,
      'np.random.seed(0)  # the uncertainty band is simulated',
      'fc = m.predict(future)',
    )

  const train = c.validation ? 'train' : 'df'
  const metrics = [
    `fit = fc["yhat"].to_numpy()[: len(${train})]`,
    `print(f"Training MAE    {np.abs(${train}['y'].to_numpy() - fit).mean():6.2f}")`,
  ]
  if (c.validation)
    metrics.push(
      `err = test["y"].to_numpy() - fc["yhat"].to_numpy()[-${n}:]`,
      'print(f"Validation MAE  {np.abs(err).mean():6.2f}")',
      'print(f"Validation RMSE {np.sqrt((err**2).mean()):6.2f}")',
      '# Event days: held-out days within 3 days of a Super Bowl or Draft',
      'event_days = {pd.Timestamp(s[k]) + pd.Timedelta(days=d) for s in seasons for k in ("superBowl", "draft") for d in range(-3, 4)}',
      'near = test["ds"].isin(event_days).to_numpy()',
      'print(f"Event-days MAE  {np.abs(err[near]).mean():6.2f}  ({near.sum()} days)")',
    )
  section('Metrics', ...metrics)

  const plot = ['fig = m.plot(fc, xlabel="date", ylabel="search interest")  # black dots: training data, blue: fit and forecast']
  if (c.validation) plot.push('plt.plot(test["ds"], test["y"], ".", ms=2, color="tab:red")  # red dots: the held-out days')
  if (focus === 'changepoints')
    plot.push(
      'add_changepoints_to_plot(fig.gca(), m, fc)  # red lines: changepoints that change the slope noticeably',
      '# Fitted slope change at each potential changepoint (in scaled units)',
      'print(pd.DataFrame({"changepoint": m.changepoints.dt.date.to_numpy(), "delta": m.params["delta"][0].round(4)}).to_string(index=False))',
    )
  plot.push('m.plot_components(fc)')
  if (focus === 'fourier' && c.yearly.on) plot.push(`plot_seasonality(m, "yearly")  # one year of the curve: the sum of ${2 * c.yearly.fourier} sine and cosine waves`)
  if (focus === 'fourier' && c.weekly.on && !c.weekly.conditional)
    plot.push(`plot_seasonality(m, "weekly")  # one week of the curve: the sum of ${2 * c.weekly.fourier} sine and cosine waves`)
  if (focus === 'holidays' && c.countryHolidays)
    plot.push(
      `# Each ${c.countryHolidays} holiday's effect${c.seasonalityMode === 'multiplicative' ? ' (multiplicative: a relative change)' : ', in search-interest points'}: one number, added on its date every year`,
      'country = [h for h in m.train_holiday_names if h not in ("superbowl", "nfl_draft")]',
      'print(pd.Series({h: round(float(fc.loc[fc[h].abs().idxmax(), h]), 2) for h in country}).sort_values().to_string())',
    )
  if (focus === 'events' && events.length) {
    plot.push(`# Each event's effect per day of its window${c.seasonalityMode === 'multiplicative' ? ' (multiplicative: a relative change)' : ', in search-interest points'}`, 'by_day = fc.set_index("ds")')
    for (const e of events)
      plot.push(
        `last = ${e.list}[${e.list} + pd.Timedelta(days=${e.upper}) <= fc["ds"].max()].max()`,
        `print("${e.name}", {d: round(float(by_day.loc[last + pd.Timedelta(days=d), "${e.name}"]), 2) for d in range(${-e.lower}, ${e.upper + 1})})`,
      )
  }
  if (focus === 'regressor' && c.regressor.on) plot.push('print(regressor_coefficients(m)[["regressor", "center", "coef"]])  # coef: the effect of one unit of the regressor (a regular-season day)')
  plot.push('plt.show()')
  section('Plots', ...plot)
  return out
}

/** What the data page currently shows. */
export interface DataView {
  tab: 'series' | 'yoy'
  from: string
  to: string
  res: Resolution
  phases: boolean
  events: boolean
  yoyRes: 'weekly' | 'monthly'
  highlight: string[]
}

/** A pandas/matplotlib script for the data page's current view (series or year over year). */
export const dataSnippet = (v: DataView): PySnippet => ({ header: '# Run locally:  pip install pandas matplotlib', packages: 'pandas matplotlib', cells: dataCells(v) })

export const dataPython = (v: DataView): string => toScript(dataSnippet(v))

/** The same steps as notebook cells. */
export function dataCells(v: DataView): PyCell[] {
  const out: PyCell[] = [
    { title: 'Imports', code: 'import json\nfrom urllib.request import urlopen\n\nimport matplotlib.pyplot as plt\nimport pandas as pd' },
    { title: 'Load the data', code: LOAD },
  ]
  if (v.tab === 'yoy') {
    const slot =
      v.yoyRes === 'weekly'
        ? 'slot = ((df["ds"] - pd.to_datetime(year.astype(str) + "-05-01")).dt.days // 7).clip(upper=51)  # week since May 1'
        : 'slot = (df["ds"].dt.month - 5) % 12  # month since May'
    out.push({
      title: 'Year over year',
      code: [
        '# Year over year: one line per NFL year, which starts in May (after the Draft)',
        'year = df["ds"].dt.year - (df["ds"].dt.month < 5)',
        slot,
        'table = df.groupby([year, slot])["y"].mean().unstack(0)',
        'table.columns = [f"{y}/{(y + 1) % 100:02d}" for y in table.columns]',
        `highlight = ${JSON.stringify(v.highlight)}`,
        '',
        'fig, ax = plt.subplots(figsize=(12, 4))',
        'for name in table.columns:',
        '    hot = name in highlight',
        '    ax.plot(table.index, table[name], lw=2 if hot else 0.8, color=None if hot else "lightgray", label=name if hot else None)',
        `ax.set(xlabel="${v.yoyRes === 'weekly' ? 'week of the NFL year (0 = early May)' : 'month of the NFL year (0 = May)'}", ylabel="search interest")`,
        'ax.legend()',
        'plt.show()',
      ].join('\n'),
    })
    return out
  }

  const lines = [`view = df[(df["ds"] >= "${v.from}") & (df["ds"] <= "${v.to}")].set_index("ds")["y"]`]
  lines.push(`print(f"{len(view)} days, average {view.mean():.1f}, peak {view.max():.0f} on {view.idxmax():%A %Y-%m-%d}")`)
  if (v.res === 'weekly') lines.push('view = view.resample("W-MON", label="left", closed="left").mean()  # weekly means, Monday to Sunday')
  if (v.res === 'monthly') lines.push('view = view.resample("MS").mean()  # monthly means')
  lines.push('', 'fig, ax = plt.subplots(figsize=(12, 4))', `ax.plot(view.index, view.to_numpy(), lw=1)`)
  if (v.phases)
    lines.push(
      'for s in seasons:  # shade the NFL phases',
      '    ax.axvspan(pd.Timestamp(s["preseason"]), pd.Timestamp(s["regular"]), color="tab:orange", alpha=0.12, lw=0)',
      '    ax.axvspan(pd.Timestamp(s["regular"]), pd.Timestamp(s["postseason"]), color="tab:green", alpha=0.12, lw=0)',
      '    ax.axvspan(pd.Timestamp(s["postseason"]), pd.Timestamp(s["superBowl"]), color="tab:red", alpha=0.14, lw=0)',
    )
  if (v.events)
    lines.push(
      'for s in seasons:  # mark the Super Bowls and Drafts',
      '    for key, color in (("superBowl", "tab:red"), ("draft", "tab:purple")):',
      `        if "${v.from}" <= s[key] <= "${v.to}":`,
      '            ax.axvline(pd.Timestamp(s[key]), color=color, lw=0.8, ls="--")',
    )
  lines.push(`ax.set_xlim(pd.Timestamp("${v.from}"), pd.Timestamp("${v.to}"))`, 'ax.set(xlabel="date", ylabel="search interest")', 'plt.show()')
  out.push({ title: 'The series', code: lines.join('\n') })
  return out
}

/**
 * A Jupyter notebook (nbformat 4.5) from the cells: an intro, an install cell, then a heading and a code cell per
 * step. In Google Colab the install is a no-op (Prophet, pandas and matplotlib come preinstalled).
 */
export function toNotebook({ cells, packages }: PySnippet, title: string, intro: string): string {
  const lines = (text: string) => text.split('\n').map((l, i, all) => (i < all.length - 1 ? l + '\n' : l))
  let id = 0
  const md = (text: string) => ({ cell_type: 'markdown', id: `cell-${++id}`, metadata: {}, source: lines(text) })
  const code = (text: string) => ({ cell_type: 'code', id: `cell-${++id}`, metadata: {}, execution_count: null, outputs: [], source: lines(text) })
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' }, language_info: { name: 'python' } },
    cells: [md(`# ${title}\n\n${intro}`), code(`%pip install -q ${packages}  # preinstalled in Google Colab`), ...cells.flatMap((c) => [md(`## ${c.title}`), code(c.code)])],
  }
  return JSON.stringify(nb, null, 1) + '\n'
}
