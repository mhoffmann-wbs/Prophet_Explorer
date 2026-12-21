# Prophet Explorer

An interactive playground for [Prophet](https://facebook.github.io/prophet/) forecasting, made for teaching. Students fit Prophet on 15 years of daily Google search interest for "NFL" (2010–2024). They switch building blocks on and off (trend changepoints, yearly and weekly seasonality, Super Bowl and Draft events, country holidays, a season regressor) and see how the forecast and its validation error change.

Everything runs in the browser. Prophet's model is re-implemented in TypeScript, so there is no backend and no Python at runtime. Tests compare the engine against real Prophet 1.6.0 on 13 reference configs, and its forecasts come within a few hundredths of a point of real Prophet's on average.

Live: https://mhoffmann-wbs.github.io/Prophet_Explorer/

## What's inside

- **Model**: every Prophet setting from the original course app, at a guided (beginner) and an advanced level. You get the forecast chart (validation or forecast mode, zoom, uncertainty band), MAE, RMSE and an event-days MAE, a log of your experiments, and the decomposition into trend, yearly and weekly seasonality, events, holidays and the regressor.
- **Setups**: nine setups that each add one idea, from a bare trend to the full NFL calendar, scored side by side on the same held-out year. The story they tell: events fix their own days, the season regressor is redundant, a weekly pattern per season phase is the big win, and too much trend flexibility hurts.
- **Building blocks**: five playgrounds that take one block apart: changepoints, Fourier terms (yearly or weekly), events, country holidays and the regressor. Each has parameter sweeps.
- **A/B compare**: two models on one chart. It shows the settings that differ, a metric diff, where B beats A over the year, and each block's contribution in points. Seven suggested pairs follow the setup story, one of them adds the US public holidays.
- **Data**: the series before any model. It has a date filter and summary numbers, the chart with NFL phases and Super Bowl / Draft markers (daily, weekly, monthly), every NFL year on top of each other, the yearly level, a table with CSV export and the NFL calendar.
- **Python code**: below the charts on every page, a collapsible panel shows the current view as a script for the real Prophet library (or pandas on the Data page). The script changes with the settings. Copy it or download it as a .py file and run it locally (`pip install prophet pandas matplotlib`), or download it as a notebook and open it in Google Colab, where Prophet is already installed.
- **Glossary**: every term in plain words, with its name in the Prophet library and links to where you can try it (deep link `#/glossary/<term>`).
- **Presenter mode** (📽 Present): larger type for projectors, and a Step-by-Step bar on every page. Step through it with ◀ ▶, the arrow keys or a presentation clicker (PageUp / PageDown); Home and End jump to the first and last step. On the Model page it builds Prophet block by block and shows each block's change in MAE. On the Data page it gives a tour of the series. On Setups, Building blocks and A/B compare it steps through the setups, the playgrounds and the suggested pairs. The Glossary is a reference page, so it only gets the larger type.

Light and dark mode, English only.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine tests (src/sim)
npm run build    # static site in dist/
```

Pushing to `main` deploys the site to GitHub Pages (`.github/workflows/deploy.yml`).

The Python scripts in `scripts/` regenerate the real-Prophet reference fixtures and the holiday calendars. They are run by hand and never during the build. See `CLAUDE.md` for the setup.

## Status

All milestones (M1–M8) are done. `PLAN.md` holds the product decisions, the model maths, the setup story and the milestones. `CLAUDE.md` describes the architecture.
