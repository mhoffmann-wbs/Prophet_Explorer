// Texts of the setups page: intro, one lesson per setup, labels for the "what changed" chips, takeaway.
// Numbers are never written here: the page shows the engine's own metrics next to the text.

export const SETUPS_INTRO = {
  lead: 'A setup is a complete set of model settings. The nine setups below add one idea at a time, from a bare trend to the full NFL calendar, and the scoreboard fits all of them on the same data: each one is trained on the history up to early January 2024, then scored on the last 365 days of data (almost all of 2024), which the model has never seen.',
  howToRead: [
    'MAE is the average error over the whole validation year, in points of search interest (0–100). Lower is better.',
    'Event-days MAE only counts the days within ±3 days of a Super Bowl or NFL Draft. It shows what the event settings do, which the yearly MAE averages away.',
    'Train MAE is the error on the data the model was fitted on. A model that is much better on training data than on unseen data is overfitting.',
    'Click a row to see that setup’s forecast and what it teaches. “Open in the model” loads it into the model workspace, so you can keep changing it from there.',
  ],
}

export interface SetupText {
  /** One line: the idea this setup shows. */
  lesson: string
  /** Why it works (or doesn't), standing on its own. */
  explain: string
  /** What to look at in the chart or the scoreboard. */
  lookAt: string
}

export const SETUP_TEXT: Record<string, SetupText> = {
  'setup-1-trend-only': {
    lesson: 'The trend alone misses the season.',
    explain:
      'With every seasonality switched off, Prophet only fits a trend: a line whose slope may change at up to 25 changepoints. It follows the long-term level of interest but cannot know that football searches rise every autumn and fall every spring.',
    lookAt: 'The forecast is an almost flat line through the middle of the 2024 data, too high in summer and far too low during the season.',
  },
  'setup-2-yearly': {
    lesson: 'The season repeats every year.',
    explain:
      'Yearly seasonality adds the same smooth curve every year, built from 10 pairs of sine and cosine waves (the Fourier order). Prophet learns from 14 past seasons when interest goes up and down, and this is the biggest single improvement on the scoreboard. It is also the app’s default setup.',
    lookAt: 'The forecast now rises in August, stays high through the season and drops after the Super Bowl. The day-to-day zigzag of the real data is still missing.',
  },
  'setup-3-weekly': {
    lesson: 'Game days: the week has a pattern too.',
    explain:
      'Weekly seasonality adds one pattern per weekday. Football is played mostly on Sundays (plus Monday and Thursday nights), so searches peak on game days. One weekly pattern is used all year round.',
    lookAt: 'The forecast gets a weekly zigzag. It fits the season well, but the same zigzag also runs through the summer, when there are no games.',
  },
  'setup-4-events': {
    lesson: 'Events fix their own days, and the yearly MAE hides it.',
    explain:
      'The Super Bowl and the NFL Draft are modelled as holidays: Prophet learns one extra effect per day around each event and adds it every year. That fixes a handful of days a year, so the MAE over 365 days hardly moves. The event-days MAE, which only counts the days around the events, improves a lot.',
    lookAt: 'Compare the event-days MAE with setup 3. Zoom the chart to early February and late April 2024 to see the two spikes the model now predicts.',
  },
  'setup-5-regressor': {
    lesson: 'Redundant: the yearly seasonality already knows when the season is.',
    explain:
      'The season regressor is an extra input that is 1 during the regular season and 0 otherwise. It sounds like useful domain knowledge, but the yearly curve already rises and falls with the season, because the season falls on the same weeks every year. The regressor adds a parameter and no new information, so the MAE stays the same.',
    lookAt: 'MAE and train MAE barely change compared with setup 4. Domain knowledge only helps if the model doesn’t already have it.',
  },
  'setup-6-conditional-weekly': {
    lesson: 'The weekly pattern depends on the phase: the biggest domain win.',
    explain:
      'A conditional weekly seasonality fits two weekly patterns: one for the season (games on Sunday, Monday and Thursday) and one for the off-season (a flat week). Each day uses the pattern of its phase. This is the domain knowledge that matters: game days only stand out when there are games.',
    lookAt: 'The summer forecast loses its zigzag, the season keeps it, and both the MAE and the train MAE drop well below setups 3–5.',
  },
  'setup-7-full-calendar': {
    lesson: 'The full NFL calendar: own weekly patterns for pre- and postseason.',
    explain:
      'This adds separate weekly patterns for the preseason (August) and the postseason (January playoffs), and turns the season regressor back on with 0.3 in the preseason and 1.5 in the postseason. Playoff games fall on Saturdays and Sundays, and preseason games draw less interest than real ones.',
    lookAt: 'A smaller step than setup 6, but still better. Most of the gain is in August and September, the preseason and the first weeks of the regular season.',
  },
  'setup-8-multiplicative': {
    lesson: 'Seasonal swings scale with the level: the best setup.',
    explain:
      'In additive mode a Sunday adds the same number of points in July as in December. In multiplicative mode it adds a percentage of the trend, so swings get bigger when interest is high. Search interest behaves like that: game-day peaks during the season are many times bigger than the weekly ups and downs of the off-season.',
    lookAt: 'The lowest MAE on the scoreboard. In the chart, the peaks during the season and the quiet summer weeks are both closer to the data.',
  },
  'setup-9-over-flexible': {
    lesson: 'More trend flexibility doesn’t help on unseen data.',
    explain:
      'This is setup 4 with the trend flexibility (changepoint prior scale) raised from 0.05 to 0.5 and changepoints allowed in 95% of the history instead of 80%. The trend can now bend almost anywhere, so it chases short-term wiggles near the end of the training data and carries them into the forecast.',
    lookAt: 'The train MAE stays the same as setup 4, but the validation MAE gets worse. Fitting the past more closely is not the same as forecasting better.',
  },
}

/** Labels for the config paths that differ between a setup and the one it builds on. */
export const CHANGE_LABEL: Record<string, string> = {
  'yearly.on': 'yearly seasonality',
  'weekly.on': 'weekly seasonality',
  'weekly.conditional': 'weekly by phase',
  'weekly.preseason': 'own preseason week',
  'weekly.postseason': 'own postseason week',
  'superBowl.on': 'Super Bowl',
  'draft.on': 'NFL Draft',
  'regressor.on': 'season regressor',
  'regressor.preseason': 'regressor preseason 0.3',
  'regressor.postseason': 'regressor postseason 1.5',
  seasonalityMode: 'multiplicative mode',
  changepointPriorScale: 'flexibility 0.5',
  changepointRange: 'changepoint range 0.95',
}

export const SETUPS_TAKEAWAY =
  'Not every piece of domain knowledge helps. The basic building blocks (yearly, then weekly) do most of the work. NFL events fix their own few days, which the yearly MAE hides. The season regressor adds nothing the yearly curve doesn’t already know. The real domain win is a weekly pattern that depends on the season phase, and multiplicative seasonality lets the swings grow with the level. A more flexible trend fits the past, not the future.'
