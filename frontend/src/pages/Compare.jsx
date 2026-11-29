import { useMemo, useState } from 'react'
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts'
import { useApi } from '../api/client'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import { fmtDecimal, fmtInt } from '../lib/format'

const METRICS = [
  { key: 'winrate', label: 'Winrate', max: 100 },
  { key: 'kda', label: 'KDA', max: 6 },
  { key: 'avg_gpm', label: 'GPM', max: 2000 },
  { key: 'avg_net_worth', label: 'Net Worth', max: 70000 },
  { key: 'avg_last_hits', label: 'Last Hits', max: 350 },
  { key: 'avg_assists', label: 'Assists', max: 25 },
]

const ROWS = [
  { key: 'matches', label: 'Spiele', digits: 0 },
  { key: 'winrate', label: 'Winrate', digits: 1, suffix: ' %' },
  { key: 'kda', label: 'KDA', digits: 2 },
  { key: 'avg_kills', label: 'Ø Kills', digits: 1 },
  { key: 'avg_deaths', label: 'Ø Deaths', digits: 1, lowerIsBetter: true },
  { key: 'avg_assists', label: 'Ø Assists', digits: 1 },
  { key: 'avg_gpm', label: 'Ø GPM', digits: 0 },
  { key: 'avg_net_worth', label: 'Ø Net Worth', digits: 0 },
  { key: 'avg_last_hits', label: 'Ø Last Hits', digits: 0 },
  { key: 'avg_denies', label: 'Ø Denies', digits: 1 },
]

function PlayerSelect({ players, value, onChange, label }) {
  return (
    <label className="select">
      <span className="eyebrow">{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange(Number(event.target.value))}>
        {players.map((player) => (
          <option key={player.account_id} value={player.account_id}>
            {player.personaname ?? player.account_id}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function Compare() {
  const { data, error, loading } = useApi('/overview')
  const [leftId, setLeftId] = useState(null)
  const [rightId, setRightId] = useState(null)

  const players = data?.players ?? []
  const left = players.find((p) => p.account_id === (leftId ?? players[0]?.account_id))
  const right = players.find(
    (p) => p.account_id === (rightId ?? players[1]?.account_id),
  )

  const radarData = useMemo(() => {
    if (!left || !right) return []
    return METRICS.map((metric) => ({
      metric: metric.label,
      a: Math.min(100, ((left[metric.key] ?? 0) / metric.max) * 100),
      b: Math.min(100, ((right[metric.key] ?? 0) / metric.max) * 100),
    }))
  }, [left, right])

  if (loading) return <p className="state">Lade Vergleich …</p>
  if (error) return <p className="state state--error">{error.message}</p>
  if (!left || !right) return <p className="state">Zu wenige Spieler für einen Vergleich.</p>

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Vergleich · Zwei Konten</span>
        <h1 className="page-title display">Gegenüberstellung</h1>
        <p className="page-lede">
          Kennzahlen relativ zur Teamskala. Der goldene Wert ist der bessere.
        </p>
      </header>

      <div className="compare-pickers">
        <PlayerSelect players={players} value={left.account_id} onChange={setLeftId} label="Links" />
        <span className="compare-vs display">vs</span>
        <PlayerSelect
          players={players}
          value={right.account_id}
          onChange={setRightId}
          label="Rechts"
        />
      </div>

      <div className="compare-grid">
        <Panel eyebrow="Profil" title="Radar">
          <div className="radar">
            <ResponsiveContainer width="100%" height={340}>
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="#2b2537" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fill: '#8b8496', fontSize: 11, letterSpacing: 1 }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name={left.personaname ?? 'Links'}
                  dataKey="a"
                  stroke="#c8a24a"
                  fill="#c8a24a"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
                <Radar
                  name={right.personaname ?? 'Rechts'}
                  dataKey="b"
                  stroke="#4e8c7e"
                  fill="#4e8c7e"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--a" />
              {left.personaname ?? left.account_id}
            </span>
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--b" />
              {right.personaname ?? right.account_id}
            </span>
          </div>
        </Panel>

        <Panel eyebrow="Werte" title="Kennzahlen">
          <div className="table-wrap">
            <table className="table table--compare">
              <thead>
                <tr>
                  <th scope="col">{left.personaname ?? left.account_id}</th>
                  <th scope="col" className="is-num">
                    Kennzahl
                  </th>
                  <th scope="col" className="is-num">
                    {right.personaname ?? right.account_id}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <RankBadge badge={left.rank_badge} size="sm" />
                  </td>
                  <td className="is-num eyebrow">Rang</td>
                  <td className="is-num">
                    <RankBadge badge={right.rank_badge} size="sm" />
                  </td>
                </tr>
                {ROWS.map((row) => {
                  const a = left[row.key]
                  const b = right[row.key]
                  const aBetter = row.lowerIsBetter ? a < b : a > b
                  const bBetter = row.lowerIsBetter ? b < a : b > a
                  return (
                    <tr key={row.key}>
                      <td className={`is-num num${aBetter ? ' is-better' : ''}`}>
                        {fmtDecimal(a, row.digits)}
                        {row.suffix ?? ''}
                      </td>
                      <td className="is-num eyebrow">{row.label}</td>
                      <td className={`is-num num${bBetter ? ' is-better' : ''}`}>
                        {fmtDecimal(b, row.digits)}
                        {row.suffix ?? ''}
                      </td>
                    </tr>
                  )
                })}
                <tr>
                  <td className="is-num num">{fmtInt(left.matches)}</td>
                  <td className="is-num eyebrow">Spiele</td>
                  <td className="is-num num">{fmtInt(right.matches)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  )
}
