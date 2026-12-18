// Narration for the Step-by-Step presenter on the Model page: the model is built block by block, one setup per step.
// Numbers are never written here: the bar shows the engine's own MAE and its change against the previous step.

export interface StepText {
  id: string
  title: string
  /** What the presenter says. */
  say: string
  lookAt: string
}

export const MODEL_TOUR = {
  name: 'Build the model',
  start:
    'Build Prophet block by block on the NFL data: from a bare trend to the full NFL calendar. Every ▶ loads the next step into the settings on the left and refits the model, and the numbers on the right show what that block changed.',
  startNote: '▶ replaces the current settings on this page (your experiments log keeps the old ones).',
  edited: 'The settings were changed by hand since this step. ▶ continues with the next step.',
}

/** In the order of the walk-through; the UI maps each id to a config (src/ui/present/modelSteps.ts). */
export const MODEL_STEPS: StepText[] = [
  {
    id: 'stiff-trend',
    title: 'A stiff trend',
    say: 'Prophet starts with a trend: a line through the data. With the trend flexibility turned all the way down it can hardly bend, so it is almost straight. The model knows nothing about football yet.',
    lookAt: 'the dashed prediction for 2024, a flat line through the middle of the data. Its MAE is the baseline for every step that follows.',
  },
  {
    id: 'trend',
    title: 'Changepoints let the trend bend',
    say: 'Now the trend may change its slope at up to 25 changepoints (the default flexibility). It follows the long-term level more closely, but it still has no idea that football has a season.',
    lookAt: 'the training MAE, which hardly changes, while the MAE on the unseen year even gets worse: the bendier trend carries its last bend into the forecast. The real problem is the missing season, not the trend.',
  },
  {
    id: 'yearly',
    title: '+ Yearly seasonality',
    say: 'Yearly seasonality adds the same smooth curve every year, built from sine and cosine waves. Prophet learns from 14 past seasons when interest rises and falls.',
    lookAt: 'the biggest single drop in MAE. The forecast now rises in August, stays high through the season and drops after the Super Bowl.',
  },
  {
    id: 'weekly',
    title: '+ Weekly seasonality',
    say: 'Football is played on Sundays, plus Monday and Thursday nights, so searches follow a weekly rhythm. Weekly seasonality adds one effect per weekday.',
    lookAt: 'the zigzag in the forecast. It helps during the season, but the same zigzag also runs through the summer, when there are no games.',
  },
  {
    id: 'events',
    title: '+ NFL events',
    say: 'The Super Bowl and the NFL Draft are single days that no seasonality can explain. Modelled as holidays, each day of their window gets its own fitted effect.',
    lookAt: 'the event-days MAE, which drops a lot, while the overall MAE hardly moves: a few days out of 365 barely change a yearly average.',
  },
  {
    id: 'regressor',
    title: '+ Season regressor',
    say: 'A regressor tells the model whether it is the regular season (1) or not (0). That sounds useful, but the yearly seasonality already knows when the season is.',
    lookAt: 'the MAE, which stays the same: the regressor is redundant. Domain knowledge only helps if the model does not have it already.',
  },
  {
    id: 'conditional',
    title: 'A weekly pattern per season phase',
    say: 'Game days only matter when there are games. Conditional weekly seasonality fits one weekly pattern for the season and another one for the off-season. The season regressor is dropped again.',
    lookAt: 'the biggest win since the yearly curve. In the weekly chart further down, Sundays stand out in season while the off-season week is flat.',
  },
  {
    id: 'multiplicative',
    title: 'The full NFL calendar, multiplicative',
    say: 'Separate weekly patterns for pre- and postseason, the regressor with phase weights, and multiplicative mode: the seasonal swings become a percentage of the trend, so they grow and shrink with the level of interest.',
    lookAt: 'the best MAE of all. Compare it with the first step: same data, same algorithm, only the setup changed.',
  },
]
