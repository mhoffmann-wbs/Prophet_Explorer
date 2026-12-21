# Prophet Explorer: Implementation Plan

Goal: a browser-only Prophet playground for teaching (self-study + live presenting) on the daily NFL search-interest series. See `CLAUDE.md` for the conventions and architecture rules.

## Status

M1 (scaffold) is done: app shell with hash routes and placeholder pages, theme tokens, the bundled CSV with its loader (`src/sim/data.ts`), and the deploy workflow. M2 (reference data) is done: `src/data/nfl_schedule.json` (calendar shared by Python and TS), `src/data/country_holidays.json`, and real-Prophet fixtures for the setups and edge configs in `src/sim/__fixtures__/`. M3 (engine) is done: `runProphet()` matches real Prophet on all 13 fixtures (forecast within 0.02–0.06 points on average, band width within 0.5%) in 50–300 ms per fit, and runs in a Web Worker. M4 (model workspace) is done: `src/ui/model/` has the settings panel (guided/advanced, with a notice when hidden advanced settings still apply), metric cards incl. event-days MAE, the experiment log (stored in localStorage, rows can be loaded back), the SVG forecast chart (display window, drag-to-zoom, tooltip, optional in-sample fit) and the decomposition. Charts are hand-rolled SVG (`src/ui/charts/`). M5 (setups + scoreboard) is done: `src/sim/setups.ts` holds the 9 setups (identical to the fixture configs), `setups.test.ts` asserts the story on the TS engine with the same claims as `reference.test.ts` (shared in `testkit.ts`), and `#/setups` fits all nine in the worker with a bar chart, a table with deltas against the setup each one builds on, and a detail panel per setup (lesson, forecast, ◀ ▶, open in the model). The model's settings panel has a “Start from a setup” picker. M6 (playgrounds) is done: `#/blocks/<changepoints|fourier|events|holidays|regressor>`, each with its own sliders on top of a fixed setup (never the workspace config), readouts against a reference fit, and parameter sweeps fitted in the worker. `src/sim/inspect.ts` derives the inspector data (Fourier waves, changepoint slopes, event effects per day, country holiday effects) and `inspect.test.ts` checks it adds back up to the engine's components. Added later: the Fourier playground switches between yearly (from setup 2) and weekly (from setup 3, orders 1–6), and a holidays playground adds a country's calendar to setup 4. Engine findings, checked in `src/sim/blocks.test.ts`: on daily data, weekly orders above 3 give exactly the same fit (7 days need only 3 waves; waves 4–6 alias waves 3–1 on whole days, and from order 7 a constant wave only shifts the curve against the trend). US holidays lower the validation MAE a little (6.58 → 6.49), with Thanksgiving by far the biggest effect (+15, NFL games every year); the other six countries move it by less than 0.05. A/B compare has a seventh suggested pair, setup 4 vs setup 4 + US holidays (a pair's B may add settings to its setup via `bPatch`): B has the lower MAE but is closer on fewer days (168 vs 197), the gain sits on Thanksgiving, Labor Day, Christmas and MLK Day, and Juneteenth (3 training dates) gets worse. A Glossary page (`#/glossary/<term>`, content in `src/content/glossary.ts`) lists every term with its Prophet name and links to where to try it; `glossary.test.ts` checks it covers every term. M7 (A/B compare) is done: `#/compare` (deep link `#/compare/4-vs-6`) fits two configs that always share the validation window, with six suggested pairs from the setup story (each with a question and what to look at), inline settings per side, the settings that differ as chips, a metric diff (incl. days each model is closer to the data), both predictions on one chart, “Where B wins” (weekly-smoothed error difference over the validation window) and the building blocks in points (multiplicative blocks × trend; weekly as an average week in/off season). Display helpers are in `src/ui/compare/derive.ts`. The setup detail links to “Compare with N”. M8 (presenter mode, data explorer, README) is done: 📽 Present puts a sticky Step-by-Step bar (`src/ui/present/`: ◀ ▶, arrow keys, PageUp/PageDown for clickers, Home/End) on every page and hides the page intros. On the Model page it builds Prophet in 8 steps (`src/sim/tour.ts`: a stiff trend, then setups 1–6 and 8), each loaded into the workspace with its MAE change. `tour.test.ts` checks the narration's claims on the engine. The Data page (`#/data`, helpers in `src/sim/explore.ts`) has the date filter, summary cards, the series (daily / weekly / monthly, phase shading, event markers, drag-to-zoom), year over year (weekly / monthly, highlightable seasons, average season, level per NFL year), the table with CSV export, the description with the NFL calendar, and a 7-step data tour. Setups, Building blocks and A/B compare step through setups, playgrounds and pairs. After M8: the forecast chart can split the band into its trend part (see the M3 findings), and each page is its own lazily loaded chunk (main bundle 226 kB instead of 538 kB). Pages load their CSS with them, so classes used on more than one page belong in `src/index.css`. Checked on the live site in Chrome (every deep link opened cold, light and dark, presenter keys on every page: no console errors, no horizontal overflow). In presenter mode the main charts shrink to fit under the sticky bar (`src/ui/present/stage.ts`), so a 1366×768 or 1280×720 screen shows bar and chart together. After M8: a collapsible “Show the Python code” panel sits below the charts on every page (model, each playground with lines for its block, the selected setup, both compare models, the data series and year-over-year views). It builds the script from the current settings, as in StatLab101, with copy, download as .py and download as a Jupyter notebook (one cell per step, plus an install cell that is a no-op in Google Colab), but no Run button: Prophet needs Stan, which Pyodide can't load. The notebook is the stand-in for running it. The scripts load the data from the public repo on GitHub. Run by hand with Prophet 1.6.0, they reproduced every fixture's training, validation and event-days MAE to two decimals.

Findings from M8 that the data texts rely on (asserted in `explore.test.ts`): the busiest day of every NFL year is a Sunday in season, in the January playoffs in 8 of the 14 complete years. The Super Bowl itself is a modest day for “NFL” (about 10), and the day after is higher every year (15–20). The day after the first Draft day is higher than the first day every year. The original app's description (“Super Bowl: the absolute peaks”) does not hold for this series and was rewritten.

## Decisions

- **Engine**: Prophet's model is re-implemented in TypeScript and fitted in the browser. Every setting is live, there is no backend, and the app deploys to GitHub Pages. The results are close to real Prophet but not identical, and the fidelity tests against Python fixtures keep them honest.
- **Data**: `~/neural-net-playground/data/NFL_daily_trends.csv` (`ds,y`, daily from 2010-01-01 to 2024-12-31, 5,479 rows, scale 0–100), bundled as a static asset. It is the only data set, so there's no data set picker.
- **Scope**: all features of the original Prophet page (core settings, NFL domain knowledge, country holidays), its data explorer page, plus setups + scoreboard, A/B compare, Step-by-Step presenter, and changepoint / Fourier playgrounds.
- **Hosting**: GitHub Pages, same workflow as the siblings. English only, neutral design, light + dark.

## Settings inventory (from `pages/ts_prophet.py`)

Keep the original's split: a **guided** level shows the beginner settings, and **advanced** shows everything else. Defaults stay as in the original.

| Group | Guided | Advanced |
|---|---|---|
| Mode & horizon | validation on/off; validation days 30–1095 (365) or forecast days 1–1825 (730) | |
| Seasonality | yearly on/off, weekly on/off | mode additive/multiplicative; yearly Fourier 2–30 (10); weekly Fourier 1–15 (5) |
| Season logic | season regressor on/off (1 in the regular season, else 0) | postseason multiplier 0–2, preseason multiplier 0–1; conditional weekly seasonality (in-season / off-season, optional separate pre- and postseason) |
| Holidays | model NFL Draft, model Super Bowls | lower/upper windows (Draft 0–7, SB 0–14); country holidays (US, CA, GB, DE, FR, JP, AU) |
| Flexibility | trend flexibility = changepoint prior scale 0.001–0.5 (0.05) | changepoint range 0.5–1.0 (0.8); seasonality / regressor / holidays prior scales |
| Growth | | linear / logistic with cap (floor 0) |
| View | display window: full / last 3 years / last 6 months / custom | |

The original adds yearly seasonality manually (period 365.25, with Prophet's built-ins switched off) and gives the off-season conditional weekly seasonality a fixed Fourier order of 3. Mirror that so the fixtures match.

## Engine (`src/sim/`)

- `types.ts`: `ProphetConfig`, `Series`, `FitResult` (forecast rows with `yhat`, `yhat_lower/upper`, `trend`, one column per component, plus `additive_terms` / `multiplicative_terms`), `Changepoint`, `Metrics`. This file is the contract between engine and UI.
- `data.ts`: CSV parse, train/validation split, resampling helpers for the data page.
- `nfl/calendar.ts`: `NFL_SCHEDULE` (2009–2027), Super Bowl roman numerals, phase flags (pre / regular / post / off season, on_season = regular ∪ post), NFL year (May–April).
- `features.ts`: Prophet's scaling, changepoint placement (25 evenly spaced over the first `changepoint_range` of the history), Fourier features, holiday columns with windows, standardised regressors, condition masks.
- `fit.ts`: negative log posterior of Prophet's Stan model with analytic gradients (logistic growth backpropagates through the γ recursion), minimised with damped Gauss-Newton. |δ| is smoothed as √(δ² + 10⁻¹²) and handled by majorize-minimize, and σ is profiled out. L-BFGS (what Stan uses) was tried first and needed 1,000–10,000 iterations (up to 17 s) even with diagonal or Cholesky preconditioning.
- `trend.ts`: piecewise linear and logistic trends. `uncertainty.ts`: Prophet's vectorized band, exact in the history, 1000 seeded samples in the future. `prophet.ts`: `runProphet(config)` ties it together.
- `metrics.ts`: MAE and RMSE on the training data and the validation window, plus the event-days MAE (MAPE was planned but dropped: the series has near-zero days in the off-season, where percentage errors blow up).
- `worker.ts` + `client.ts`: fits off the main thread, with an LRU cache keyed by `configKey(config)`.
- `setups.ts` + `setups.test.ts`: see below.
- Tests: feature builders, gradient check (analytic vs. numeric), fidelity vs. `__fixtures__/`, calendar, setups story.

Fit budget: measured 50–300 ms per fit in Node (real Prophet: 0.1–0.9 s), so the 9-setup scoreboard takes 2–3 s. Run it in the worker with progress feedback.

Findings from M3 worth showing in the app:
- On this series the uncertainty band is almost all observation noise. With the default flexibility (0.05) real Prophet's band is only 1.5% wider after 730 days (trend part 0.4 points), and on every setup the trend adds under 2 points to a 10–28 point band after the 365 validation days. Only a very flexible trend fans it out: setup 4 with flexibility 0.5 in forecast mode grows from 19.5 to 25.6 points after 730 days and to 67 after 5 years, 65 of them from the trend (our engine: 29 and 90, because its MAP point puts more into the deltas, see below). The forecast chart's “Split the band” toggle shows the trend part (`trendOnlyLower/Upper` in `FitResult`; Prophet's own `trend_lower/upper` are in the fixtures and the sampler matches them within 1.2% on Prophet's parameters); `band.test.ts` checks its text.
- k and the early changepoints trade off (several fits reach the same forecast with quite different k), so don't present k on its own as "the growth rate". The same holds for single deltas: neighbouring changepoints share a bend, and a bar can differ from Prophet's by as much as its own size. Their sum is well determined: the slope carried into the forecast matches Prophet within 0.17 points/yr on every fixture (`fidelity.test.ts`). The app never shows k alone; the changepoint playground's bar caption says to read the bars as rough positions.

Findings from M6 (engine sweeps on setups 2, 4 and 5), which the playground texts rely on:
- Trend flexibility: training MAE barely moves (5.26 → 5.21 from 0.001 to 0.5), validation MAE rises steadily (6.53 → 6.70, 7.19 with range 0.95). The stiffest trend forecasts best.
- Yearly Fourier order does not overfit here: validation MAE falls from 8.01 (order 1) to 7.27 (order 30), with diminishing returns. The first 2 waves explain ~89% of the curve.
- The season regressor saves 3.14 MAE without yearly seasonality (10.58 → 7.44) and nothing with it (6.58 → 6.59).
- In this data the Super Bowl spike is on the Monday after the game (Sunday ≈ 10, Monday 15–20 in every year), and the Draft peaks the day after the first round. The +1 day gets the biggest effect, the game day a negative one (it corrects the weekly Sunday bump). Wide windows don't stay neutral: ±7 days (game-free Sundays) get large negative effects. A small holidays prior scale (0.05) improves the event-days MAE (3.03 → 2.77).

## Setups

Measured with real Prophet 1.6.0 on the 365-day validation window (`scripts/export_reference.py`, asserted in `src/sim/reference.test.ts`). Event-days MAE = validation days within ±3 days of a Super Bowl or Draft.

| # | Setup | Val MAE | Event-days MAE | Train MAE | Lesson |
|---|---|---|---|---|---|
| 1 | Trend only | 11.55 | 8.95 | 7.66 | the trend alone misses the season |
| 2 | + Yearly | 7.37 | 4.66 | 5.33 | the season repeats every year |
| 3 | + Weekly | 6.69 | 5.12 | 5.33 | game days |
| 4 | + NFL events (Super Bowl, Draft) | 6.58 | **3.02** | 5.25 | events fix their own days; the yearly MAE hides it |
| 5 | + Season regressor | 6.58 | 3.63 | 5.24 | **redundant**: yearly seasonality already knows when the season is |
| 6 | Conditional weekly (in/off season) + events | 4.93 | 3.00 | 2.98 | the weekly pattern depends on the phase: the biggest domain win |
| 7 | Full NFL calendar (+ pre/post weekly, regressor 0.3/1.5) | 4.64 | 2.58 | 2.69 | |
| 8 | Full calendar, multiplicative | **3.66** | 2.21 | 2.39 | seasonal swings scale with the level: the best setup |
| 9 | Over-flexible trend (setup 4, flexibility 0.5, range 0.95) | 7.12 | 3.81 | 5.23 | more flexibility doesn't help on unseen data |

The scoreboard shows val MAE, RMSE, event-days MAE, train MAE and the number of fitted parameters. Two things change compared with the original app:
- **Event-days MAE** becomes a metric card next to MAE / RMSE. Without it, events look useless.
- The original takeaway ("events and the season regressor are worth more than tweaking") needs rewording. The regressor is a lesson in redundancy, not a win. The real domain win is the season-dependent weekly pattern.

## Views (`src/ui/`)

- **Model workspace** (main page): settings panel, metric cards (MAE / RMSE / event-days MAE / validation days in validation mode; peak, YoY trend growth or saturation headroom, season bonus in forecast mode), the forecast chart (training line, ground-truth points, dashed prediction, uncertainty band, tooltip with actual / predicted / delta / % error), and the experiment log (last 10 runs, best MAE highlighted, a warning to compare only equal validation windows).
- **Decomposition**: trend, yearly curve (Jan–Dec), weekly bars (grouped per season phase when conditional), regressor impact, and the event components zoomed to the first Super Bowl / Draft inside the validation or forecast window (with the "increase the horizon" hint when none falls inside), plus country-holiday bars.
- **Inspectors / playgrounds**:
  - *Changepoints*: candidate positions, fitted deltas as bars, the trend's bends, and the effect of flexibility and range.
  - *Fourier*: the sin/cos terms of order 1…N stacking up to the seasonal curve, with an order slider.
  - *Events*: the windows drawn on the calendar, and the fitted effect per day offset.
  - *Regressor*: the 0/1 (or multiplier) signal over a season, and its fitted coefficient.
- **Setups + scoreboard**: one-click setups (replace the original's 3 presets) and the scoreboard table/chart.
- **A/B compare**: two configs on one chart, with metric diff and component diff.

Findings from M7 that the compare texts rely on (engine, validation window): 2 vs 3, one weekly pattern wins Sep–Jan and loses Mar–Jul. 3 vs 4, the gap is flat except early Feb and late Apr. 4 vs 5, the regressor takes ~3 points from the yearly curve and the trend, same MAE. 4 vs 6, −1.68 MAE although B is closer on only 184 of 365 days (big wins in season). 7 vs 8, B is closer on 281 of 365 days and its yearly and weekly parts are bigger in every month. 4 vs 9, A is closer on 249 days.
- **Step-by-Step presenter**: builds the model block by block (trend → changepoints → yearly → weekly → events → regressor), showing the forecast and MAE after each block, with narration, large type and ◀ ▶ / arrow keys.
- **Data explorer** (`#/data`): port of `trends_explorer.py`, with the series chart (date filter, daily / weekly / monthly resolution, season-phase shading, Draft / Super Bowl markers), year-over-year view (one line per NFL year, May–April), table, and the data description.

## Milestones

- **M1 Scaffold**: copy the sibling setup (Vite, React, TS, Vitest, oxlint, deploy workflow, `index.css` tokens, hash routes), git init, bundle the CSV.
- **M2 Reference data**: `scripts/export_reference.py` (real Prophet on the setups and a few edge configs: logistic, multiplicative, conditional weekly, country holidays) and `scripts/export_holidays.py`. Run once and commit the JSON.
- **M3 Engine**: types, calendar, features, fit (with gradient check), predict, uncertainty, metrics, worker. Fidelity tests green.
- **M4 Model workspace**: settings panel (guided/advanced), forecast chart, metrics, experiment log, decomposition.
- **M5 Setups + scoreboard**, with `setups.test.ts` asserting the story.
- **M6 Playgrounds**: changepoints, Fourier, events, regressor.
- **M7 A/B compare**.
- **M8 Presenter mode, data explorer page**, README, polish.

## Open questions

- ~~The charting approach~~: decided in M4: hand-rolled SVG. The full forecast chart (~7,300 points) redraws fast enough for hover and zoom.

## Working agreements

- Commit at the end of each milestone (or meaningful sub-step).
- Parallel work goes to subagents with narrow scopes, and `src/sim/types.ts` is the contract between engine and UI.
