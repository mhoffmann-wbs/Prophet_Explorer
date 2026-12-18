# Prophet Explorer: Implementation Plan

Goal: a browser-only Prophet playground for teaching (self-study + live presenting) on the daily NFL search-interest series. See `CLAUDE.md` for the conventions and architecture rules.

## Status

M1 (scaffold) is done: app shell with hash routes and placeholder pages, theme tokens, the bundled CSV with its loader (`src/sim/data.ts`), and the deploy workflow. M2 (reference data) is done: `src/data/nfl_schedule.json` (calendar shared by Python and TS), `src/data/country_holidays.json`, and real-Prophet fixtures for the setups and edge configs in `src/sim/__fixtures__/`. Next: M3 (engine).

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
- `fit.ts`: negative log posterior of Prophet's Stan model, with analytic gradients, minimised with L-BFGS. The |δ| term of the Laplace prior needs a smooth approximation (or a proximal step), so document the choice. Logistic growth adjusts the offsets at the changepoints as Prophet does.
- `predict.ts`: components and `yhat`; the uncertainty band from seeded trend simulation (sample count tuned for speed, 80% interval like Prophet's default).
- `metrics.ts`: MAE, RMSE, MAPE on the validation window.
- `worker.ts`: runs fits off the main thread, with an LRU cache keyed by the model-relevant config.
- `setups.ts` + `setups.test.ts`: see below.
- Tests: feature builders, gradient check (analytic vs. numeric), fidelity vs. `__fixtures__/`, calendar, setups story.

Fit budget: one fit on the full daily series should finish in well under a second on a laptop. The scoreboard fits every setup, so run those fits in the worker with progress feedback.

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

- The charting approach: hand-rolled SVG like the siblings, or a small library? Default to SVG unless the forecast chart's zoom/pan gets too costly.
- The uncertainty sample count vs. speed: measure in M3.

## Working agreements

- Commit at the end of each milestone (or meaningful sub-step).
- Parallel work goes to subagents with narrow scopes, and `src/sim/types.ts` is the contract between engine and UI.
