export function Placeholder({ title, milestone }: { title: string; milestone: string }) {
  return (
    <div className="home card">
      <h2>{title}</h2>
      <p className="muted">Coming in {milestone} (see PLAN.md).</p>
    </div>
  )
}
