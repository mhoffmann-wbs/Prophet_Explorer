// Collapsible Python snippet below a chart: highlighted code that follows the current settings, with copy and
// download. Same idea as StatLab101's PythonPanel, without the in-browser run (Prophet needs Stan, which Pyodide lacks).
import hljs from 'highlight.js/lib/core'
import python from 'highlight.js/lib/languages/python'
import { useMemo, useState } from 'react'
import { PYTHON_TEXT } from '../../content/python'
import { toNotebook, toScript, type PySnippet } from '../../sim/python'
import './python.css'

hljs.registerLanguage('python', python)

interface Props {
  snippet: PySnippet
  /** Notebook heading, e.g. "Setup 4: + NFL events". */
  title: string
  /** One sentence on what the code does, for the notebook's intro. */
  what: string
  /** Shown above the code: how to use it. */
  note?: string
  /** File name for the downloads, without extension. */
  file?: string
  /** Summary label (defaults to "Show the Python code"). */
  label?: string
}

function save(text: string, file: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  Object.assign(document.createElement('a'), { href: url, download: file }).click()
  URL.revokeObjectURL(url)
}

export function PythonPanel({ snippet, title, what, note = PYTHON_TEXT.model, file = 'prophet_explorer', label = PYTHON_TEXT.summary }: Props) {
  const code = useMemo(() => toScript(snippet), [snippet])
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  // Highlight only while open: the code changes with every slider move.
  const html = useMemo(() => (open ? hljs.highlight(code, { language: 'python' }).value : ''), [code, open])

  const copy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <details className="python card" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="py-badge">py</span>
        <span className="section-title">{label}</span>
      </summary>
      {open && (
        <div className="py-body">
          <div className="py-bar">
            <small className="muted">{note}</small>
            <div className="py-actions">
              <button type="button" className="btn small" onClick={copy}>
                {copied ? PYTHON_TEXT.copied : PYTHON_TEXT.copy}
              </button>
              <button type="button" className="btn small" onClick={() => save(code, `${file}.py`, 'text/x-python')}>
                {PYTHON_TEXT.download}
              </button>
              <button
                type="button"
                className="btn small"
                title={PYTHON_TEXT.notebookHelp}
                onClick={() => save(toNotebook(snippet, title, PYTHON_TEXT.notebookIntro(what)), `${file}.ipynb`, 'application/x-ipynb+json')}
              >
                {PYTHON_TEXT.notebook}
              </button>
            </div>
          </div>
          {/* Scrollable code must be keyboard-reachable (WCAG 2.1.1), hence the tabindex. */}
          <pre tabIndex={0} role="region" aria-label="Python code">
            <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
          </pre>
        </div>
      )}
    </details>
  )
}
