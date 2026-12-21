import { lazy, Suspense, useEffect, useState } from 'react'
import { Home } from './ui/pages/Home'
import { PresenterContext } from './ui/present/context'
import { href, ROUTES, useRoute } from './ui/routes'
import './App.css'

// Each page is its own chunk, loaded when it is first opened, so the start page doesn't wait for all of them.
const ModelPage = lazy(() => import('./ui/model/ModelPage').then((m) => ({ default: m.ModelPage })))
const SetupsPage = lazy(() => import('./ui/setups/SetupsPage').then((m) => ({ default: m.SetupsPage })))
const BlocksPage = lazy(() => import('./ui/blocks/BlocksPage').then((m) => ({ default: m.BlocksPage })))
const ComparePage = lazy(() => import('./ui/compare/ComparePage').then((m) => ({ default: m.ComparePage })))
const DataPage = lazy(() => import('./ui/data/DataPage').then((m) => ({ default: m.DataPage })))
const GlossaryPage = lazy(() => import('./ui/glossary/GlossaryPage').then((m) => ({ default: m.GlossaryPage })))

/** Prophet's building blocks; the same colours mark them in every chart. */
const LEGEND = [
  ['trend', 'Trend'],
  ['yearly', 'Yearly'],
  ['weekly', 'Weekly'],
  ['events', 'NFL events'],
  ['holidays', 'Holidays'],
  ['regressor', 'Season regressor'],
] as const

export default function App() {
  const [route, go] = useRoute()
  const theme = useTheme()
  const presenter = usePresenter()

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={href('home')}>
          <span className="logo" aria-hidden>
            ⌇
          </span>
          <div>
            <h1>Prophet Explorer</h1>
            <p className="muted">Try out Prophet setups on daily NFL search interest</p>
          </div>
        </a>
        <ul className="legend">
          {LEGEND.map(([comp, label]) => (
            <li key={comp}>
              <span className={`swatch comp-${comp}`} />
              {label}
            </li>
          ))}
        </ul>
        <div className="top-actions">
          <button
            className={'btn' + (presenter.on ? ' active' : '')}
            onClick={presenter.toggle}
            aria-pressed={presenter.on}
            title="Presenter mode: larger type, and a Step-by-Step bar on every page (◀ ▶, arrow keys or a clicker)"
          >
            📽 Present
          </button>
          <button className="btn" onClick={theme.toggle} aria-label="Toggle dark mode">
            {theme.dark ? '☀︎' : '☾'}
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Sections">
        {ROUTES.map((r) => (
          <button
            key={r.id}
            className={'tab' + (route.id === r.id ? ' active' : '')}
            aria-current={route.id === r.id ? 'page' : undefined}
            onClick={() => go(r.id)}
          >
            {r.label}
          </button>
        ))}
      </nav>

      <main className="page">
        <PresenterContext.Provider value={presenter.on}>
        <Suspense fallback={<p className="muted page-loading">Loading…</p>}>
        {route.id === 'home' ? (
          <Home />
        ) : route.id === 'model' ? (
          <ModelPage />
        ) : route.id === 'setups' ? (
          <SetupsPage param={route.param} />
        ) : route.id === 'blocks' ? (
          <BlocksPage param={route.param} />
        ) : route.id === 'compare' ? (
          <ComparePage param={route.param} />
        ) : route.id === 'glossary' ? (
          <GlossaryPage param={route.param} />
        ) : (
          <DataPage />
        )}
        </Suspense>
        </PresenterContext.Provider>
      </main>
    </div>
  )
}

function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('theme')
      if (saved) return saved === 'dark'
    } catch {
      /* storage unavailable */
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  })
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light')
    } catch {
      /* storage unavailable */
    }
  }, [dark])
  return { dark, toggle: () => setDark((d) => !d) }
}

/** Presenter mode: larger type everywhere, plus the Step-by-Step bar on each page (src/ui/present/). */
function usePresenter() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem('prophet-explorer:present') === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    document.documentElement.dataset.present = String(on)
    try {
      localStorage.setItem('prophet-explorer:present', on ? '1' : '0')
    } catch {
      /* storage unavailable */
    }
  }, [on])
  return { on, toggle: () => setOn((o) => !o) }
}
