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
  - **Fit**: MAP estimate of Prophet's Stan model (Laplace prior on changepoint deltas, normal priors on seasonality/holiday/regressor betas, half-normal on noise), done with L-BFGS and analytic gradients. Linear and logistic growth (cap/floor), additive and multiplicative modes.
  - **Uncertainty**: Prophet's interval logic (simulated future changepoints from the fitted deltas plus observation noise). It uses a **seeded** RNG, so the same config always draws the same band.
  - **Output**: `ProphetConfig` + data → a `FitResult` holding the forecast (`yhat`, bounds, and every component column like Prophet's `predict()`), the changepoints with their deltas, the betas per block, and validation metrics. The UI renders `FitResult`s and never re-implements model logic.
  - `nfl/`: the NFL calendar (draft, preseason, regular season, postseason, Super Bowl dates per season) and the phase flags, ported from `nfl_schedule.py`.
  - `holidays/`: country holiday calendars as static data (see "Reference data" below).
  - `setups.ts`: the named setups for the scoreboard and presets.
- Fits run in a **Web Worker** and are cached by the model-relevant part of the config. View settings (display window, chart zoom) must never trigger a refit, the same rule as the original app.
- `src/content/`: explanation text per component and the glossary (port the relevant terms from `neural-net-playground/pages/utils/glossary.py`), kept apart from the components that render it.
- `src/ui/`: the model workspace (settings panel, forecast chart, metrics, decomposition), component inspectors and playgrounds (changepoints, Fourier terms, events, regressor), setups + scoreboard, A/B compare, the data explorer page and the presenter bar.

### Reference data and fidelity

- `scripts/` holds Python helpers that are run by hand, never at build time:
  - `export_reference.py` fits **real** Prophet on a handful of configs and writes their forecasts and components to `src/sim/__fixtures__/`.
  - `export_holidays.py` dumps the `holidays` package's calendars (which Prophet's `add_country_holidays` uses) for the supported countries and years to JSON.
- Fidelity tests compare the TS engine against those fixtures with tolerances (forecast close to Prophet's, components with the same shape). If a test drifts, fix the engine. Don't loosen the tolerance without saying why.

### The setups are the teaching backbone

Each named setup shows one idea (domain events help, the season regressor helps, too much trend flexibility overfits, etc.). `src/sim/setups.test.ts` asserts the scoreboard's story on the default validation window. When you tune the engine, the data or the setups, keep it passing. If the story stops holding, change the setups, not the engine.
