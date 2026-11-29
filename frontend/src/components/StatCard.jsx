export default function StatCard({ label, value, hint, tone }) {
  return (
    <div className={`stat${tone ? ` stat--${tone}` : ''}`}>
      <span className="eyebrow">{label}</span>
      <span className="stat-value display">{value}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  )
}
