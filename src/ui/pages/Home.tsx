import { href } from '../routes'

export function Home() {
  return (
    <div className="home card">
      <h2>Forecast NFL search interest with Prophet</h2>
      <p>
        Prophet splits a time series into building blocks: a <b className="c-trend">trend</b>,{' '}
        <b className="c-yearly">yearly</b> and <b className="c-weekly">weekly seasonality</b>,{' '}
        <b className="c-events">special events</b> and <b className="c-regressor">extra regressors</b>. It fits each block
        and adds them up, which makes its forecasts easy to explain.
      </p>
      <p className="muted">
        Here you fit Prophet on 15 years of daily Google searches for “NFL” and see what each setting does. Everything runs in
        your browser.
      </p>
      <p>
        <a className="btn primary" href={href('model')}>
          Open the model
        </a>{' '}
        <a className="btn" href={href('setups')}>
          Compare nine setups
        </a>{' '}
        <a className="btn" href={href('data')}>
          Look at the data first
        </a>
      </p>
      <p className="muted small">
        Presenting to a class? Press <b>📽 Present</b> at the top: the type gets larger and every page gets a Step-by-Step bar.
        Use ◀ ▶, the arrow keys or a presentation clicker to build the model block by block, tour the data, or walk through
        the setups.
      </p>
    </div>
  )
}
