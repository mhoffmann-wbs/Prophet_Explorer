// Beginner-friendly definitions for help texts and tooltips. The general terms are ported from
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
  changepoint: 'A moment where the trend is allowed to change direction or speed.',
  changepointPriorScale:
    'How easily the trend may bend at a changepoint. Small values keep the trend stiff, large values let it follow every bump (and overfit).',
  changepointRange:
    'The share of the training history in which Prophet places its 25 potential changepoints. The rest, at the end, gets none, so the trend cannot react to the last few months of noise.',
  regressor: "An extra input that helps explain the target, e.g. 'is it NFL regular season?'.",
  holidayEffect: "A one-off bump on special days (Super Bowl, Draft) that seasonality alone can't explain.",
  holidayWindow:
    'How many days before (lower window) and after (upper window) the event get their own effect. Prophet fits one separate number per day of the window.',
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
