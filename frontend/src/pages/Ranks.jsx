import { Link } from 'react-router-dom'
import { useApi } from '../api/client'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import RankChart from '../components/RankChart'
import StatCard from '../components/StatCard'
import { fmtDate, fmtInt, fmtRelative } from '../lib/format'

export default function Ranks() {
  const { data, error, loading } = useApi('/ranks')

  if (loading) return <p className="state">Lade Rangverlauf ...</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Rangdaten</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const players = data?.players ?? []
  const withRank = players.filter((player) => player.ranked_matches > 0)
  const totalRanked = players.reduce((sum, player) => sum + (player.ranked_matches ?? 0), 0)
  const topProgress = [...players]
    .filter((player) => player.flat_progress !== null)
    .sort((a, b) => b.flat_progress - a.flat_progress)[0]
  const latest = [...players]
    .filter((player) => player.last_ranked)
    .sort((a, b) => b.last_ranked - a.last_ranked)[0]

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Rangverlauf · Team</span>
        <h1 className="page-title display">Auf der Leiter</h1>
        <p className="page-lede">
          Rang und Ladder-Fortschritt aus den Ranked-Matches. Der Fortschritt ist die
          flache Leiterposition innerhalb der Saison; History-Zeilen aus dem Dump
          enthalten keine Rangdaten.
        </p>
      </header>

      <div className="stat-row">
        <StatCard
          label="Spieler mit Rangdaten"
          value={fmtInt(withRank.length)}
          hint={`von ${players.length} Konten`}
        />
        <StatCard label="Ranked Matches" value={fmtInt(totalRanked)} hint="mit Rangfortschritt" />
        <StatCard
          label="Höchster Fortschritt"
          value={topProgress ? fmtInt(topProgress.flat_progress) : '—'}
          hint={topProgress ? topProgress.personaname ?? topProgress.account_id : undefined}
        />
        <StatCard
          label="Letztes Ranked"
          value={latest ? fmtRelative(latest.last_ranked) : '—'}
          hint={latest ? `${latest.personaname ?? latest.account_id} · ${fmtDate(latest.last_ranked)}` : undefined}
        />
      </div>

      <Panel eyebrow="Verlauf" title="Fortschritt über die Zeit">
        <RankChart
          series={withRank.map((player) => ({
            account_id: player.account_id,
            personaname: player.personaname,
            points: player.history,
          }))}
        />
      </Panel>

      <Panel eyebrow="Aktueller Stand" title="Rang pro Spieler">
        {players.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Spieler</th>
                  <th scope="col">Rang</th>
                  <th scope="col" className="is-num">
                    Fortschritt
                  </th>
                  <th scope="col" className="is-num">
                    Ranked Matches
                  </th>
                  <th scope="col" className="is-num">
                    Zuletzt
                  </th>
                </tr>
              </thead>
              <tbody>
                {players.map((player) => (
                  <tr key={player.account_id}>
                    <td>
                      <Link to={`/players/${player.account_id}`} className="ledger-player">
                        {player.avatarfull ? (
                          <img
                            className="ledger-avatar"
                            src={player.avatarfull}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span className="ledger-avatar ledger-avatar--empty" aria-hidden="true" />
                        )}
                        <span className="ledger-name">
                          {player.personaname ?? player.account_id}
                        </span>
                      </Link>
                    </td>
                    <td>
                      <RankBadge badge={player.rank_badge} size="sm" />
                    </td>
                    <td className="is-num num">
                      {player.flat_progress === null ? '—' : fmtInt(player.flat_progress)}
                    </td>
                    <td className="is-num num">{fmtInt(player.ranked_matches)}</td>
                    <td className="is-num num">
                      {player.last_ranked ? fmtDate(player.last_ranked) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Noch keine Spieler in der Datenbank.</p>
        )}
      </Panel>
    </div>
  )
}
