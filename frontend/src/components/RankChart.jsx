import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useRanks } from '../api/client'
import { fmtDate, fmtInt } from '../lib/format'
import { rankLabel } from '../lib/ranks'

const GRID = '#2b2537'
const TICK = { fill: '#8b8496', fontSize: 11, letterSpacing: 1 }
const COLORS = [
  '#c8a24a',
  '#4e8c7e',
  '#b56576',
  '#6d8bc9',
  '#d08c60',
  '#8f7bb3',
  '#7fa650',
  '#c46d5e',
]

function RankTooltip({ active, payload, ranks }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tip">
      <span className="chart-tip-title">{fmtDate(point.time)}</span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">{point.player}</span>
        <span className={`chart-tip-value${point.won ? ' is-win' : ' is-loss'}`}>
          {point.won ? 'Sieg' : 'Niederlage'}
        </span>
      </span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">Rang</span>
        <span className="chart-tip-value">{rankLabel(point.badge, ranks)}</span>
      </span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">Fortschritt</span>
        <span className="chart-tip-value num">{fmtInt(point.progress)}</span>
      </span>
      {point.delta !== null && point.delta !== undefined ? (
        <span className="chart-tip-row">
          <span className="chart-tip-name">Delta</span>
          <span
            className={`chart-tip-value num${point.delta >= 0 ? ' is-win' : ' is-loss'}`}
          >
            {point.delta >= 0 ? '+' : ''}
            {fmtInt(point.delta)}
          </span>
        </span>
      ) : null}
    </div>
  )
}

export default function RankChart({ series, height = 300 }) {
  const ranks = useRanks()
  const list = (series ?? []).filter((entry) => entry.points?.length)
  if (!list.length) {
    return (
      <p className="empty">
        Noch keine Rangdaten. Rangfortschritt kommt nur aus Ranked-Matches im Dump.
      </p>
    )
  }

  const rows = []
  for (const entry of list) {
    for (const point of entry.points) {
      rows.push({
        time: point.start_time,
        label: fmtDate(point.start_time),
        [`s${entry.account_id}`]: point.flat_progress,
        player: entry.personaname ?? entry.account_id,
        badge: point.badge,
        progress: point.flat_progress,
        delta: point.delta,
        won: point.won,
      })
    }
  }
  rows.sort((a, b) => a.time - b.time)

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            minTickGap={48}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[0, 'auto']}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(value) => fmtInt(value)}
          />
          <Tooltip content={<RankTooltip ranks={ranks} />} cursor={{ stroke: GRID }} />
          {list.map((entry, index) => (
            <Line
              key={entry.account_id}
              type="monotone"
              dataKey={`s${entry.account_id}`}
              name={entry.personaname ?? String(entry.account_id)}
              stroke={COLORS[index % COLORS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div className="legend">
        {list.map((entry, index) => (
          <span key={entry.account_id} className="legend-item">
            <span
              className="legend-swatch"
              style={{ background: COLORS[index % COLORS.length] }}
            />
            {entry.personaname ?? entry.account_id}
          </span>
        ))}
      </div>
    </div>
  )
}
