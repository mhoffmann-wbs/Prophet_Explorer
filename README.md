# Prophet Explorer

An interactive playground for [Prophet](https://facebook.github.io/prophet/) forecasting, made for teaching. Students fit Prophet on 15 years of daily Google search interest for "NFL" (2010–2024). They switch building blocks on and off (trend changepoints, yearly and weekly seasonality, Super Bowl and Draft events, country holidays, a season regressor) and see how the forecast and its validation error change.

Everything runs in the browser. Prophet's model is re-implemented in TypeScript, so there is no backend and no Python at runtime.

Live: https://mhoffmann-wbs.github.io/Prophet_Explorer/

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine tests
npm run build    # static site in dist/
```

Status and roadmap: see [PLAN.md](PLAN.md).
