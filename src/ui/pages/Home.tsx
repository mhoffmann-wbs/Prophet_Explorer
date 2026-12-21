import { BLOCK_IDS, BLOCKS } from '../../content/blocks'
import { HOME_PRESENT, HOME_TILES } from '../../content/home'
import { href } from '../routes'

export function Home() {
  return (
    <div className="home">
      <section className="home-hero card">
        <div>
          <h2>Forecast NFL search interest with Prophet</h2>
          <p>
            Prophet splits a time series into building blocks: a <b className="c-trend">trend</b>,{' '}
            <b className="c-yearly">yearly</b> and <b className="c-weekly">weekly seasonality</b>,{' '}
            <b className="c-events">special events</b> and <b className="c-regressor">extra regressors</b>. It fits each
            block and adds them up, which makes its forecasts easy to explain.
          </p>
          <p className="muted">
            Here you fit Prophet on 15 years of daily Google searches for “NFL” and see what each setting does. Everything
            runs in your browser.
          </p>
          <p className="home-cta">
            <a className="btn primary" href={href('model')}>
              Open the model
            </a>
            <span className="muted small">or follow the five steps below.</span>
          </p>
        </div>
        <aside className="home-present">
          <p className="section-title">Presenting to a class?</p>
          <p className="small">{HOME_PRESENT}</p>
        </aside>
      </section>

      <p className="section-title">Suggested path</p>
      <ol className="home-tiles">
        {HOME_TILES.map((t, i) => (
          <li key={t.route} className={'home-tile card' + (t.reference ? ' reference' : '')}>
            <span className="home-step" aria-hidden>
              {t.reference ? 'A–Z' : i + 1}
            </span>
            <h3>
              {/* The title link stretches over the whole tile (see .home-tile a.home-link::after). */}
              <a className="home-link" href={href(t.route)}>
                {t.title}
              </a>
            </h3>
            <p>{t.what}</p>
            <p className="muted small">
              <b>You learn:</b> {t.learn}
            </p>
            {t.route === 'blocks' && (
              <p className="home-chips">
                {BLOCK_IDS.map((b) => (
                  <a key={b} className="home-chip" href={href('blocks', b)}>
                    <span className={`swatch comp-${BLOCKS[b].comp}`} /> {BLOCKS[b].short}
                  </a>
                ))}
              </p>
            )}
            <span className="home-open" aria-hidden>
              Open →
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
