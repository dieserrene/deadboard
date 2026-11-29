import { fmtDecimal } from '../lib/format'

export default function WinrateBar({ value, width = 120 }) {
  const safe = Math.max(0, Math.min(100, value ?? 0))
  return (
    <span className="wr" style={{ '--wr-width': `${width}px` }}>
      <span className="wr-track" aria-hidden="true">
        <span className="wr-axis" />
        <span
          className={`wr-fill${safe >= 50 ? ' is-good' : ' is-bad'}`}
          style={{ width: `${safe}%` }}
        />
      </span>
      <span className="wr-value num">{value === null || value === undefined ? '—' : `${fmtDecimal(value, 1)} %`}</span>
    </span>
  )
}
