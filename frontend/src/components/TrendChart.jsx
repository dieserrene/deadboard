import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmtDate, fmtDecimal } from '../lib/format'

const GRID = '#2b2537'
const TICK = { fill: '#8b8496', fontSize: 11, letterSpacing: 1 }
const BRASS = '#c8a24a'
const VERDIGRIS = '#4e8c7e'

function TooltipBox({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <span className="chart-tip-title">{label}</span>
      {payload.map((entry) => (
        <span key={entry.dataKey} className="chart-tip-row">
          <span className="chart-tip-swatch" style={{ background: entry.color ?? entry.fill }} />
          <span className="chart-tip-name">{entry.name}</span>
          <span className="chart-tip-value num">{entry.value}</span>
        </span>
      ))}
    </div>
  )
}

function PlayerTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="chart-tip">
      <span className="chart-tip-title">{fmtDate(point.start_time)}</span>
      <span className="chart-tip-row">
        <span className="chart-tip-name">Ergebnis</span>
        <span className={`chart-tip-value${point.won ? ' is-win' : ' is-loss'}`}>
          {point.won ? 'Sieg' : 'Niederlage'}
        </span>
      </span>
      <span className="chart-tip-row">
        <span className="chart-tip-swatch" style={{ background: BRASS }} />
        <span className="chart-tip-name">Winrate kumulativ</span>
        <span className="chart-tip-value num">{fmtDecimal(point.winrate, 1)} %</span>
      </span>
      <span className="chart-tip-row">
        <span className="chart-tip-swatch" style={{ background: VERDIGRIS }} />
        <span className="chart-tip-name">Form (letzte 20)</span>
        <span className="chart-tip-value num">{fmtDecimal(point.form20, 1)} %</span>
      </span>
    </div>
  )
}

export function PlayerTrendChart({ points }) {
  const data = (points ?? []).map((point) => ({
    ...point,
    label: fmtDate(point.start_time),
  }))
  if (!data.length) return <p className="empty">Noch keine Matches für einen Verlauf.</p>
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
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
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={TICK}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(value) => `${value} %`}
          />
          <Tooltip content={<PlayerTooltip />} cursor={{ stroke: GRID }} />
          <Line
            type="monotone"
            dataKey="winrate"
            name="Winrate kumulativ"
            stroke={BRASS}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="form20"
            name="Form (letzte 20)"
            stroke={VERDIGRIS}
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="legend">
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--a" />
          Winrate kumulativ
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--b" />
          Form (letzte 20 Spiele)
        </span>
      </div>
    </div>
  )
}

function monthLabel(month) {
  const [year, monthNumber] = month.split('-')
  const date = new Date(Number(year), Number(monthNumber) - 1, 1)
  return date.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' })
}

export function TeamTrendChart({ months }) {
  const data = (months ?? []).map((entry) => ({
    ...entry,
    label: monthLabel(entry.month),
  }))
  if (!data.length) return <p className="empty">Noch keine Matchdaten für einen Verlauf.</p>
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: GRID }}
            minTickGap={24}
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
            width={52}
          />
          <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(200, 162, 74, 0.06)' }} />
          <Bar
            yAxisId="matches"
            dataKey="matches"
            name="Matches"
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
          Matches (rechts)
        </span>
      </div>
    </div>
  )
}
