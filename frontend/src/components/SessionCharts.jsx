import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmtDecimal, fmtInt } from '../lib/format'

const GRID = '#2b2537'
const TICK = { fill: '#8b8496', fontSize: 11, letterSpacing: 1 }
const BRASS = '#c8a24a'

function TimeTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tip">
      <span className="chart-tip-title">{label}</span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">Spieler-Matches</span>
        <span className="chart-tip-value num">{fmtInt(point.matches)}</span>
      </span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">Winrate</span>
        <span className="chart-tip-value num">
          {point.winrate === null || point.winrate === undefined
            ? '—'
            : `${fmtDecimal(point.winrate, 1)} %`}
        </span>
      </span>
    </div>
  )
}

export default function TimeDistributionChart({ data, xKey, labels, height = 240 }) {
  const rows = (data ?? []).map((entry) => ({
    ...entry,
    label:
      typeof labels === 'function'
        ? labels(entry[xKey])
        : labels?.[entry[xKey]] ?? String(entry[xKey]),
  }))
  if (!rows.some((row) => row.matches > 0)) {
    return <p className="empty">Noch keine Matchdaten für diese Verteilung.</p>
  }
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            interval={0}
            minTickGap={8}
          />
          <YAxis
            yAxisId="winrate"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(value) => `${value} %`}
          />
          <YAxis
            yAxisId="matches"
            orientation="right"
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<TimeTooltip />} cursor={{ fill: 'rgba(200, 162, 74, 0.06)' }} />
          <Bar
            yAxisId="matches"
            dataKey="matches"
            name="Spieler-Matches"
            fill="rgba(139, 132, 150, 0.28)"
            radius={[2, 2, 0, 0]}
            isAnimationActive={false}
          />
          <Line
            yAxisId="winrate"
            type="monotone"
            dataKey="winrate"
            name="Winrate"
            stroke={BRASS}
            strokeWidth={2}
            dot={{ r: 2, fill: BRASS, strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="legend">
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--a" />
          Winrate (links)
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--muted" />
          Spieler-Matches (rechts)
        </span>
      </div>
    </div>
  )
}
