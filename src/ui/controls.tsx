import { useId, useState, type ReactNode } from 'react'
import './controls.css'

/** ⓘ button that unfolds an explanation inline (readable on a projector, unlike a hover tooltip). */
export function Help({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={'help-btn' + (open ? ' open' : '')} aria-expanded={open} aria-label="Explain" onClick={() => setOpen((o) => !o)}>
        i
      </button>
      {open && <span className="help-text">{children}</span>}
    </>
  )
}

export function Check({ label, checked, onChange, disabled, help }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; help?: ReactNode }) {
  return (
    <div className={'ctl check' + (disabled ? ' disabled' : '')}>
      <label>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {help && <Help>{help}</Help>}
    </div>
  )
}

interface SliderProps {
  label: ReactNode
  value: number
  min: number
  max: number
  step?: number
  /** Log scale: for parameters that span orders of magnitude (prior scales). */
  log?: boolean
  format?: (v: number) => string
  onChange: (v: number) => void
  disabled?: boolean
  help?: ReactNode
}

const LOG_STEPS = 200

export function Slider({ label, value, min, max, step = 1, log, format = String, onChange, disabled, help }: SliderProps) {
  const id = useId()
  // A log slider works on 0…LOG_STEPS and maps to [min, max] geometrically, rounded to 3 significant digits.
  const toPos = (v: number) => (log ? Math.round((Math.log(v / min) / Math.log(max / min)) * LOG_STEPS) : v)
  const fromPos = (p: number) => (log ? Number((min * (max / min) ** (p / LOG_STEPS)).toPrecision(3)) : p)
  return (
    <div className={'ctl slider' + (disabled ? ' disabled' : '')}>
      <div className="ctl-row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{format(value)}</output>
        {help && <Help>{help}</Help>}
      </div>
      <input
        id={id}
        type="range"
        min={log ? 0 : min}
        max={log ? LOG_STEPS : max}
        step={log ? 1 : step}
        value={toPos(value)}
        disabled={disabled}
        onChange={(e) => onChange(fromPos(Number(e.target.value)))}
      />
    </div>
  )
}

export function Segmented<T extends string>({ label, value, options, onChange, help }: { label?: ReactNode; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; help?: ReactNode }) {
  return (
    <div className="ctl">
      {(label || help) && (
        <div className="ctl-row">
          {label && <span className="ctl-label">{label}</span>}
          {help && <Help>{help}</Help>}
        </div>
      )}
      <div className="segmented" role="radiogroup">
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'active' : ''} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
