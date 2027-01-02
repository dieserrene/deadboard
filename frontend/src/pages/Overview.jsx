import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../api/client'
import FormStrip from '../components/FormStrip'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import StatCard from '../components/StatCard'
import { TeamTrendChart } from '../components/TrendChart'
import WinrateBar from '../components/WinrateBar'
import { fmtDecimal, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

const COLUMNS = [
  { key: 'personaname', label: 'Spieler', align: 'left' },
  { key: 'rank_badge', label: 'Rang', align: 'left' },
  { key: 'winrate', label: 'Winrate', align: 'left' },
  { key: 'kda', label: 'KDA', align: 'right' },
  { key: 'avg_gpm', label: 'GPM', align: 'right' },
  { key: 'avg_net_worth', label: 'Ø Net Worth', align: 'right' },
  { key: 'matches', label: 'Spiele', align: 'right' },
  { key: 'form', label: 'Form', align: 'left' },
]

function sortValue(player, key) {
  if (key === 'personaname') return player.personaname ?? String(player.account_id)
  return player[key] ?? -Infinity
}

export default function Overview() {
  const { data, error, loading } = useApi('/overview')
  const { data: trend } = useApi('/trend')
  const [sort, setSort] = useState({ key: 'winrate', dir: 'desc' })

  const players = useMemo(() => {
    const list = [...(data?.players ?? [])]
    list.sort((a, b) => {
      const av = sortValue(a, sort.key)
      const bv = sortValue(b, sort.key)
      if (typeof av === 'string' || typeof bv === 'string') {
        return sort.dir === 'asc'
          ? String(av).localeCompare(String(bv), 'de')
          : String(bv).localeCompare(String(av), 'de')
      }
      return sort.dir === 'asc' ? av - bv : bv - av
    })
    return list
  }, [data, sort])

  function toggleSort(key) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'personaname' ? 'asc' : 'desc' },
    )
  }

  if (loading) return <p className="state">Lade Teamdaten …</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Daten verfügbar</p>
        <p className="state-body">{error.message}</p>
        <p className="state-body">
          Starte den Grabber mit <code>uv run python get_history.py</code> und lade die Seite
          danach neu.
        </p>
      </div>
    )
  }

  const team = data?.team ?? {}

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Übersicht · Team</span>
        <h1 className="page-title display">Duel Ledger</h1>
        <p className="page-lede">
          Alle acht Konten, ein Vergleich. Sortiere nach der Kennzahl, die dich interessiert.
        </p>
      </header>

      <div className="stat-row">
        <StatCard label="Matches" value={fmtInt(team.matches)} hint="alle Konten zusammen" />
        <StatCard
          label="Winrate"
          value={`${fmtDecimal(team.winrate, 1)} %`}
          hint={`${fmtInt(team.wins)} Siege`}
          tone={team.winrate >= 50 ? 'good' : 'bad'}
        />
        <StatCard label="Ø GPM" value={fmtInt(team.avg_gpm)} hint="Gold pro Minute" />
        <StatCard label="Ø Matchdauer" value={fmtDuration(team.avg_duration)} hint="Minuten" />
      </div>

      <Panel eyebrow="Verlauf" title="Winrate pro Monat">
        <TeamTrendChart months={trend} />
      </Panel>

      <Panel
        eyebrow="Direktvergleich"
        title="Spieler"
        actions={<span className="panel-note">Klick auf eine Spalte sortiert</span>}
      >
        <div className="table-wrap">
          <table className="table table--ledger">
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.align === 'right' ? 'is-num' : undefined}
                  >
                    <button
                      type="button"
                      className={`sort${sort.key === column.key ? ' is-active' : ''}`}
                      onClick={() => toggleSort(column.key)}
                    >
                      {column.label}
                      <span className="sort-mark" aria-hidden="true">
                        {sort.key === column.key ? (sort.dir === 'asc' ? '▲' : '▼') : '·'}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {players.map((player) => (
                <tr key={player.account_id}>
                  <td>
                    <Link to={`/players/${player.account_id}`} className="ledger-player">
                      {player.avatarfull ? (
                        <img className="ledger-avatar" src={player.avatarfull} alt="" loading="lazy" />
                      ) : (
                        <span className="ledger-avatar ledger-avatar--empty" aria-hidden="true" />
                      )}
                      <span className="ledger-name">
                        {player.personaname ?? player.account_id}
                        <span className="ledger-sub num">
                          zuletzt {fmtRelative(player.last_match)}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <RankBadge badge={player.rank_badge} size="sm" />
                  </td>
                  <td>
                    <WinrateBar value={player.winrate} />
                  </td>
                  <td className="is-num num">{fmtDecimal(player.kda, 2)}</td>
                  <td className="is-num num">{fmtInt(player.avg_gpm)}</td>
                  <td className="is-num num">{fmtInt(player.avg_net_worth)}</td>
                  <td className="is-num num">{fmtInt(player.matches)}</td>
                  <td>
                    <FormStrip results={player.form} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
