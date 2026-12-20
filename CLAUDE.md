# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Prophet Explorer** is an interactive teaching app where students try different setups of a Prophet forecasting model on one data set: daily Google search interest for "NFL", 2010–2024. It belongs to the same family as the RAG Explorer (`~/Documents/GenAI_playground`) and the MLOps Explorer (`~/Documents/MLOps_Explorer`) and follows their conventions. When in doubt about structure, styling or tooling, copy what they do.

It is a rebuild of the Streamlit Prophet app in `~/neural-net-playground` (`prophet_app.py` → `pages/ts_prophet.py`, `pages/data_prophet.py`, `pages/utils/nfl_schedule.py`, `pages/utils/trends_explorer.py`). Use that app as the reference for **features and content** (settings, NFL calendar, explanations, presets), but not for its code structure or its dark amber styling. Take only the Prophet parts; ignore the rest of neural-net-playground.

`PLAN.md` holds the product decisions, the model maths, the setup story and the milestones. Read it before adding features.

Audience: bootcamp students doing self-study **and** instructors presenting live. Every explanation must stand on its own, and every main view needs a Step-by-Step presenter mode with large visuals. UI and content are in English only. The design is neutral and brand-free with light and dark mode, and the CSS tokens come from the siblings' `src/index.css`.

## Stack & commands

Vite + React + TypeScript, Vitest and oxlint, the same setup as the siblings. It builds to a static site with `base: './'` and deploys to GitHub Pages through `.github/workflows/deploy.yml` (npm ci → npm test → npm run build), copied from the siblings. Navigation is hash-based (e.g. `#/model`, `#/data`), so deep links work on Pages.

- `npm run dev`: dev server
- `npm run build`: typecheck + static build to `dist/`
- `npm run lint` (oxlint) / `npm run typecheck` (`tsc -b`)
- `npm test`: Vitest. One file: `npx vitest run src/sim/fit.test.ts`. One test: `npx vitest run -t "events beat plain prophet"`.

Tests cover `src/sim/` only. There are no UI or E2E tests.

## Architecture

The **simulation engine** is kept strictly separate from the **UI**, as in the siblings:

- `src/sim/`: pure, deterministic TypeScript with no React imports. It is a real re-implementation of Prophet's model, not a fake:
  - **Design matrix**: Prophet's time scaling (t ∈ [0, 1] over the training history) and y scaling (absmax). It holds changepoint columns, Fourier features per seasonality (including conditional ones), holiday indicator columns with lower/upper windows, and extra regressors (standardised like Prophet does).
  - **Fit**: MAP estimate of Prophet's Stan model (Laplace prior on changepoint deltas, normal priors on seasonality/holiday/regressor betas, half-normal on noise), with analytic gradients. Linear and logistic growth (cap/floor), additive and multiplicative modes. Stan uses L-BFGS; we use **damped Gauss-Newton** (`src/sim/fit.ts`: smoothed |δ| via majorize-minimize, σ profiled in closed form), because L-BFGS needed thousands of iterations on this badly conditioned problem. Fits take 50–300 ms, and our optimum's posterior is equal to or better than Stan's on every fixture.
  - **Uncertainty** (`uncertainty.ts`): Prophet's vectorized interval logic (simulated future changepoints from the fitted deltas plus observation noise, 1000 samples). In the history the band is pure noise, so it is computed exactly instead of sampled. It uses a **seeded** RNG, so the same config always draws the same band.
  - **Output**: `ProphetConfig` + data → a `FitResult` holding the forecast (`yhat`, bounds, and every component column like Prophet's `predict()`), the changepoints with their deltas, the betas per block, and validation metrics. The UI renders `FitResult`s and never re-implements model logic.
  - `nfl/`: phase flags and NFL-year helpers over `src/data/nfl_schedule.json`. That JSON is the single source of the calendar for both TS and `scripts/nfl.py`, so phase rules must stay identical on both sides.
  - Country holidays come from `src/data/country_holidays.json` (see "Reference data" below).
  - `explore.ts`: data-page helpers (resampling, phase segments, events in a range, year over year, CSV).
  - `tour.ts`: the presenter's Model-page walk-through (one config per step). `tour.test.ts` checks the claims the narration in `src/content/present.ts` makes.
  - `inspect.ts`: inspector data for the playgrounds (Fourier waves, changepoint slopes, event effects per day), derived from a `FitResult`.
  - `python.ts`: the Python snippets for the “Show the Python code” panels (`src/ui/python/PythonPanel.tsx`: highlighted, copy, download as .py or as a Jupyter notebook for Google Colab, no in-browser run because Prophet needs Stan). A snippet is a list of titled cells (`prophetSnippet` / `dataSnippet`), and `toScript` / `toNotebook` render it. `prophetPython(config, focus?)` mirrors `build_model()` in `scripts/export_reference.py`, so change both together. `python.test.ts` checks the model layout against the fixtures. `dataPython()` mirrors the data page's helpers in `explore.ts`.
  - `setups.ts`: the named setups for the scoreboard and presets, with the same configs as `CONFIGS` in `scripts/export_reference.py` (a test checks this).
- `runProphet(config)` in `src/sim/prophet.ts` is the entry point. The UI calls it only through `fitProphet()` in `src/sim/client.ts`, which runs it in a **Web Worker** (`worker.ts`) and caches results by `configKey(config)`. View settings (display window, chart zoom) must never trigger a refit, the same rule as the original app.
- `src/content/`: explanation text per component and the glossary (port the relevant terms from `neural-net-playground/pages/utils/glossary.py`), kept apart from the components that render it.
- `src/ui/`: the model workspace (settings panel, forecast chart, metrics, decomposition), component inspectors and playgrounds (changepoints, Fourier terms, events, regressor), setups + scoreboard, A/B compare, the data explorer page and the presenter bar. Presenter mode is a React context (`src/ui/present/context.ts`). Each page renders its own `PresenterBar` with its steps, and texts that make claims about the data or the fits get a test in `src/sim/`.

### Reference data and fidelity

`scripts/` holds Python helpers that are run by hand, never at build time or in CI. Set up with `uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r scripts/requirements.txt`, and run them from `scripts/` (e.g. `../.venv/bin/python export_reference.py setup-4`, where the optional args filter config ids).

- `export_reference.py` fits **real** Prophet (pinned 1.6.0) on the setups and edge configs and writes one JSON each to `src/sim/__fixtures__/`. A fixture holds the config (the same camelCase shape as the TS `ProphetConfig`), Prophet's scaling, the fitted params with beta column names, the metrics, and every 3rd forecast row with all component columns. Its `build_model()` is the reference for how a config maps onto Prophet calls. Tests load the fixtures via `src/sim/__fixtures__/index.ts`.
- `export_holidays.py` dumps `prophet.make_holidays` calendars (2009–2030) for the 7 supported countries.
- `src/sim/reference.test.ts` asserts the setup story on the real-Prophet numbers. `src/sim/fidelity.test.ts` compares the engine against the same fixtures: model layout exactly (column names, prior scales, changepoints, components, modes, regressor scaling), numbers within tolerances, and our objective ≤ Stan's at Prophet's own parameters. `src/sim/testkit.ts` caches fixture fits for tests. If a test drifts, fix the engine, and don't loosen a tolerance without saying why. After changing a config in the script, regenerate its fixture.

### The setups are the teaching backbone

Each named setup shows one idea (events fix their own days, the season regressor is redundant with yearly seasonality, season-dependent weekly patterns are the big win, too much trend flexibility hurts on unseen data). The story and its numbers are in `PLAN.md` under "Setups". `reference.test.ts` asserts it on real Prophet, and `src/sim/setups.test.ts` asserts it on the TS engine (both use `assertSetupStory` in `testkit.ts`). When you tune the engine, the data or the setups, keep it passing. If the story stops holding, change the setups, not the engine.
