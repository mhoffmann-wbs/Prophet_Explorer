// Beginner-friendly definitions for help texts, tooltips and the Glossary page. The general terms are ported from
// neural-net-playground/pages/utils/glossary.py; the Prophet-specific ones are new.

export const GLOSSARY = {
  // General
  overfitting:
    'The model memorises the training data, including its noise, and does worse on new data. Training score up, validation score down.',
  underfitting: 'The model is too simple to capture the pattern, so it does badly on training and validation data alike.',
  validation:
    'Hiding part of the data from the model during training and using it afterwards to check how well the model works on data it has never seen.',
  // Time series
  trend: 'The long-term direction of a series, e.g. NFL interest slowly growing over the years.',
  seasonality: 'A pattern that repeats on a fixed schedule, e.g. every football season or every weekend.',
  seasonalPeriod: 'How long one cycle of a seasonality takes: 365.25 days for the yearly pattern, 7 days for the weekly one.',
  resolution:
    'How far apart the data points are: one value per day, per week or per month. Averaging to a coarser resolution hides short patterns like the weekly one.',
  horizon: 'How many steps into the future the model has to predict.',
  backtest:
    'Pretend it is the past: train on older data, forecast the most recent part and compare the forecast with what really happened.',
  residual:
    "The error that is left over: actual value minus the model's fitted value. Good models leave residuals that look like random noise.",
  mae: 'Mean Absolute Error: the average size of the forecast errors, in the same unit as the data (here: points of search interest).',
  rmse: 'Root Mean Squared Error: like MAE but punishes large misses more strongly.',
  eventMae:
    'MAE on the validation days within ±3 days of a Super Bowl or NFL Draft only. These few days barely move the overall MAE, so this metric shows whether the model gets the big events right.',
  // Prophet
  decomposition:
    'Splitting the forecast into its building blocks (trend, seasonalities, events, holidays, regressors) and showing each one on its own. Added up, they give the forecast.',
  yhat: 'Prophet’s name for the forecast (ŷ, “y hat”): the model’s predicted value for a day. yhat_lower and yhat_upper are the edges of the uncertainty band.',
  changepoint: 'A moment where the trend is allowed to change direction or speed.',
  changepointPriorScale:
    'How easily the trend may bend at a changepoint. Small values keep the trend stiff, large values let it follow every bump (and overfit).',
  changepointRange:
    'The share of the training history in which Prophet places its 25 potential changepoints. The rest, at the end, gets none, so the trend cannot react to the last few months of noise.',
  regressor: "An extra input that helps explain the target, e.g. 'is it NFL regular season?'.",
  holidayEffect: "A one-off bump on special days (Super Bowl, Draft) that seasonality alone can't explain.",
  holidayWindow:
    'How many days before (lower window) and after (upper window) the event get their own effect. Prophet fits one separate number per day of the window.',
  countryHolidays:
    'The public holidays of one country, built into Prophet. Each holiday gets one effect on its date, learned from all its past dates. They only help if the holidays change the series, like Thanksgiving with its NFL games.',
  fourierOrder:
    'How wiggly the seasonal curve may be. Prophet builds it from sine and cosine waves; the order is how many of them. Higher values capture sharper peaks but can overfit.',
  priorScale:
    "How large a block's effect may get before Prophet starts penalising it. Small values shrink the effect towards zero (regularisation), large values leave it free.",
  seasonalityMode:
    'Additive: the seasonal swing is the same number of points every year. Multiplicative: it is a percentage of the trend, so it grows when the level grows.',
  conditionalSeasonality:
    'A seasonality that only applies on some days. Here: one weekly pattern during the NFL season, another one in the off-season, because game days only matter when there are games.',
  growth:
    'Linear: the trend can grow without limit. Logistic: the trend flattens out as it approaches a cap (a saturation level), like a market that runs out of new customers.',
  cap: 'Logistic growth only: the level the trend can approach but never cross.',
  uncertaintyInterval:
    'The band in which Prophet expects 80% of the actual values. It combines the noise around the fit with the chance that the trend changes again in the future. In the training history only the noise counts; “Split the band” under the chart shows how much the trend adds.',
} as const

export type Term = keyof typeof GLOSSARY
export const term = (t: Term) => GLOSSARY[t]

/** A place in the app where a term shows up: a route and an optional second segment (as in routes.ts). */
export type SeeAlso = readonly [label: string, route: 'model' | 'setups' | 'blocks' | 'compare' | 'data', param?: string]

export interface GlossaryEntry {
  id: Term
  name: string
  /** The term's name in the Prophet Python library, where it has one (argument, method or column). */
  prophet?: string
  seeAlso?: SeeAlso[]
}

/** The Glossary page: every term, grouped, in reading order within each group. */
export const GLOSSARY_GROUPS: { title: string; entries: GlossaryEntry[] }[] = [
  {
    title: 'Time series basics',
    entries: [
      { id: 'trend', name: 'Trend', prophet: 'trend (column of predict())', seeAlso: [['Changepoints playground', 'blocks', 'changepoints']] },
      { id: 'seasonality', name: 'Seasonality', prophet: 'add_seasonality()', seeAlso: [['Fourier terms playground', 'blocks', 'fourier'], ['Data: year over year', 'data']] },
      { id: 'seasonalPeriod', name: 'Seasonal period', prophet: 'add_seasonality(period=…)', seeAlso: [['Fourier terms playground', 'blocks', 'fourier']] },
      { id: 'resolution', name: 'Resolution', seeAlso: [['Data page', 'data']] },
      { id: 'horizon', name: 'Horizon', prophet: 'make_future_dataframe(periods=…)', seeAlso: [['Model page', 'model']] },
    ],
  },
  {
    title: 'Checking a forecast',
    entries: [
      { id: 'validation', name: 'Validation', seeAlso: [['Model page', 'model'], ['Setups scoreboard', 'setups']] },
      { id: 'backtest', name: 'Backtest', prophet: 'prophet.diagnostics.cross_validation()' },
      { id: 'residual', name: 'Residual' },
      { id: 'mae', name: 'MAE (mean absolute error)', prophet: 'performance_metrics() → mae', seeAlso: [['Setups scoreboard', 'setups']] },
      { id: 'rmse', name: 'RMSE (root mean squared error)', prophet: 'performance_metrics() → rmse', seeAlso: [['Model page', 'model']] },
      { id: 'eventMae', name: 'Event-days MAE', seeAlso: [['Events playground', 'blocks', 'events'], ['Setups scoreboard', 'setups']] },
      { id: 'overfitting', name: 'Overfitting', seeAlso: [['Changepoints playground', 'blocks', 'changepoints'], ['A/B compare', 'compare', '4-vs-9']] },
      { id: 'underfitting', name: 'Underfitting', seeAlso: [['Fourier terms playground', 'blocks', 'fourier']] },
    ],
  },
  {
    title: 'Prophet’s building blocks',
    entries: [
      { id: 'decomposition', name: 'Decomposition', prophet: 'plot_components()', seeAlso: [['Model page', 'model']] },
      { id: 'changepoint', name: 'Changepoint', prophet: 'n_changepoints=25, m.changepoints', seeAlso: [['Changepoints playground', 'blocks', 'changepoints']] },
      { id: 'changepointPriorScale', name: 'Trend flexibility (changepoint prior scale)', prophet: 'changepoint_prior_scale=0.05', seeAlso: [['Changepoints playground', 'blocks', 'changepoints'], ['A/B compare', 'compare', '4-vs-9']] },
      { id: 'changepointRange', name: 'Changepoint range', prophet: 'changepoint_range=0.8', seeAlso: [['Changepoints playground', 'blocks', 'changepoints']] },
      { id: 'growth', name: 'Growth (linear or logistic)', prophet: 'growth="linear" | "logistic"', seeAlso: [['Model page', 'model']] },
      { id: 'cap', name: 'Cap', prophet: 'df["cap"]', seeAlso: [['Model page', 'model']] },
      { id: 'fourierOrder', name: 'Fourier order', prophet: 'add_seasonality(fourier_order=…)', seeAlso: [['Fourier terms playground', 'blocks', 'fourier']] },
      { id: 'seasonalityMode', name: 'Seasonality mode', prophet: 'seasonality_mode="additive" | "multiplicative"', seeAlso: [['A/B compare', 'compare', '7-vs-8']] },
      { id: 'conditionalSeasonality', name: 'Conditional seasonality', prophet: 'add_seasonality(condition_name=…)', seeAlso: [['A/B compare', 'compare', '4-vs-6']] },
      { id: 'holidayEffect', name: 'Holiday effect (events)', prophet: 'Prophet(holidays=df)', seeAlso: [['Events playground', 'blocks', 'events'], ['A/B compare', 'compare', '3-vs-4']] },
      { id: 'holidayWindow', name: 'Holiday window', prophet: 'lower_window, upper_window', seeAlso: [['Events playground', 'blocks', 'events']] },
      { id: 'countryHolidays', name: 'Country holidays', prophet: 'add_country_holidays(country_name="US")', seeAlso: [['Holidays playground', 'blocks', 'holidays']] },
      { id: 'regressor', name: 'Extra regressor', prophet: 'add_regressor()', seeAlso: [['Regressor playground', 'blocks', 'regressor'], ['A/B compare', 'compare', '4-vs-5']] },
    ],
  },
  {
    title: 'Fitting and reading the forecast',
    entries: [
      { id: 'priorScale', name: 'Prior scale', prophet: 'seasonality_prior_scale, holidays_prior_scale, add_regressor(prior_scale=…)', seeAlso: [['Events playground', 'blocks', 'events'], ['Holidays playground', 'blocks', 'holidays']] },
      { id: 'yhat', name: 'yhat', prophet: 'yhat, yhat_lower, yhat_upper (columns of predict())', seeAlso: [['Model page', 'model']] },
      { id: 'uncertaintyInterval', name: 'Uncertainty interval', prophet: 'interval_width=0.8', seeAlso: [['Model page', 'model']] },
    ],
  },
]

export const GLOSSARY_INTRO =
  'Every term this app uses, in plain words. Where a term has a name in the Prophet Python library, it is shown next to it, so you can find the setting in the code. The links take you to the place in the app where you can try it out.'
