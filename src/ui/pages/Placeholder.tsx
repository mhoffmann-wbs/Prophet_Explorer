import type { ReactNode } from 'react'

export function Placeholder({ title, milestone, children }: { title: string; milestone: string; children?: ReactNode }) {
  return (
    <div className="home card">
      <h2>{title}</h2>
      <p className="muted">Coming in {milestone} (see PLAN.md).</p>
      {children}
    </div>
  )
}
