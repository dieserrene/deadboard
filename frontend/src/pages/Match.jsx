import { Link, useParams } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import Panel from '../components/Panel'
import { fmtDateTime, fmtDuration, fmtInt } from '../lib/format'

function TeamBoard({ title, players }) {
  const { byId } = useHeroes()
  return (
    <div className="board">
      <header className="board-head">
        <span className="eyebrow">{title}</span>
        <span className={`board-result${players[0]?.won ? ' is-win' : ' is-loss'}`}>
          {players[0]?.won ? 'Sieg' : 'Niederlage'}
        </span>
      </header>
      <ul className="board-list">
        {players.map((player) => {
          const hero = byId.get(player.hero_id)
          return (
            <li key={player.account_id} className="board-row">
              <Link to={`/players/${player.account_id}`} className="board-player">
                {player.avatarfull ? (
                  <img className="board-avatar" src={player.avatarfull} alt="" loading="lazy" />
                ) : (
                  <span className="board-avatar board-avatar--empty" aria-hidden="true" />
                )}
                {player.personaname ?? player.account_id}
              </Link>
              <span className="board-hero">
                {hero?.images?.icon_hero_card_webp ? (
                  <img className="hero-thumb" src={hero.images.icon_hero_card_webp} alt="" loading="lazy" />
                ) : null}
                {hero?.name ?? `Held ${player.hero_id}`}
              </span>
              <span className="board-kda num">
                {player.kills} / {player.deaths} / {player.assists}
              </span>
              <span className="board-nw num">{fmtInt(player.net_worth)}</span>
              <span className="board-lh num">
                {player.last_hits} / {player.denies}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function Match() {
  const { matchId } = useParams()
  const { data, error, loading } = useApi(`/matches/${matchId}`)

  if (loading) return <p className="state">Lade Match …</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Match nicht gefunden</p>
        <p className="state-body">{error.message}</p>
        <Link className="state-link" to="/">
          Zurück zur Übersicht
        </Link>
      </div>
    )
  }

  const players = data.players
  const first = players[0]
  const teams = ['Team0', 'Team1'].map((team) => ({
    team,
    players: players.filter((player) => player.team === team),
  }))

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Match · {first.match_mode}</span>
        <h1 className="page-title display">Match {data.match_id}</h1>
        <p className="page-lede num">
          {fmtDateTime(first.start_time)} · {fmtDuration(first.duration_s)} Minuten
        </p>
      </header>

      <div className="board-grid">
        {teams.map(({ team, players: teamPlayers }) =>
          teamPlayers.length ? (
            <Panel key={team} eyebrow={team === 'Team0' ? 'Team 0' : 'Team 1'} title="Aufstellung">
              <TeamBoard title={`${teamPlayers.length} Spieler`} players={teamPlayers} />
            </Panel>
          ) : null,
        )}
      </div>
    </div>
  )
}
