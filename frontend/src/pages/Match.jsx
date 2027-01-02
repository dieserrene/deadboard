import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import { ItemCard } from '../components/DeadlockElements'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import { fmtDateTime, fmtDecimal, fmtDuration, fmtInt } from '../lib/format'

const TEAM_LABELS = { Team0: 'Team 0', Team1: 'Team 1' }

function teamLabel(team) {
  return TEAM_LABELS[team] ?? team
}

function MvpBadge({ rank }) {
  if (!rank) return null
  return (
    <span className={`mvp${rank === 1 ? ' is-first' : ''}`} title="MVP-Wertung des Matches">
      {rank === 1 ? 'MVP' : `MVP #${rank}`}
    </span>
  )
}

function TeamSummary({ team, badge }) {
  return (
    <article className={`team-card${team.won ? ' is-win' : ' is-loss'}`}>
      <header className="team-card-head">
        <span className="eyebrow">{teamLabel(team.team)}</span>
        <span className={`board-result${team.won ? ' is-win' : ' is-loss'}`}>
          {team.won ? 'Sieg' : 'Niederlage'}
        </span>
      </header>
      <div className="team-card-stats">
        <div>
          <span className="eyebrow">Kills</span>
          <span className="team-card-value display num">{fmtInt(team.kills)}</span>
        </div>
        <div>
          <span className="eyebrow">Deaths</span>
          <span className="team-card-value display num">{fmtInt(team.deaths)}</span>
        </div>
        <div>
          <span className="eyebrow">Assists</span>
          <span className="team-card-value display num">{fmtInt(team.assists)}</span>
        </div>
        <div>
          <span className="eyebrow">Net Worth</span>
          <span className="team-card-value display num">{fmtInt(team.net_worth)}</span>
        </div>
        <div>
          <span className="eyebrow">Ø GPM</span>
          <span className="team-card-value display num">{fmtInt(team.avg_gpm)}</span>
        </div>
        <div>
          <span className="eyebrow">Spieler</span>
          <span className="team-card-value display num">{fmtInt(team.players)}</span>
        </div>
      </div>
      {badge ? (
        <div className="team-card-rank">
          <span className="eyebrow">Ø Rang</span>
          <RankBadge badge={badge} size="sm" />
        </div>
      ) : null}
    </article>
  )
}

function PlayerItems({ items }) {
  if (!items?.length) return <p className="empty">Keine Item-Daten für dieses Match.</p>
  return (
    <div className="match-items">
      {items.map((item, index) => (
        <figure
          key={`${item.item_id}-${index}`}
          className={`match-item${item.sold_time_s ? ' is-sold' : ''}`}
          title={item.sold_time_s ? `verkauft bei ${fmtDuration(item.sold_time_s)}` : undefined}
        >
          <ItemCard itemId={item.item_id} />
          <figcaption className="match-item-time num">
            {fmtDuration(item.game_time_s)}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

function PlayerRow({ player }) {
  const { byId } = useHeroes()
  const [open, setOpen] = useState(false)
  const hero = byId.get(player.hero_id)
  const items = player.items ?? []

  return (
    <li className={`match-row${open ? ' is-open' : ''}`}>
      <div className="match-row-main">
        <Link to={`/players/${player.account_id}`} className="board-player">
          {player.avatarfull ? (
            <img className="board-avatar" src={player.avatarfull} alt="" loading="lazy" />
          ) : (
            <span className="board-avatar board-avatar--empty" aria-hidden="true" />
          )}
          <span className="match-player-name">{player.personaname ?? player.account_id}</span>
        </Link>
        <span className="board-hero">
          {hero?.images?.icon_hero_card_webp ? (
            <img className="hero-thumb" src={hero.images.icon_hero_card_webp} alt="" loading="lazy" />
          ) : null}
          {hero?.name ?? `Held ${player.hero_id}`}
        </span>
        <span className="match-kda num" title={`KDA ${fmtDecimal(player.kda, 2)}`}>
          {player.kills} / {player.deaths} / {player.assists}
        </span>
        <span className="match-stat num" title="Gold pro Minute">
          {fmtInt(player.gpm)}
        </span>
        <span className="match-stat num" title="Net Worth">
          {fmtInt(player.net_worth)}
        </span>
        <span className="match-stat num" title="Last Hits / Denies">
          {player.last_hits} / {player.denies}
        </span>
        <span className="match-stat num" title="Level">
          {player.player_level ?? '—'}
        </span>
        <span className="match-badges">
          <MvpBadge rank={player.mvp_rank} />
          {player.abandon_match_time_s ? (
            <span className="match-badge match-badge--abandon">Verlassen</span>
          ) : null}
          <RankBadge badge={player.player_rank_initial_display_rank} size="sm" />
        </span>
        <button
          type="button"
          className={`match-items-toggle${open ? ' is-open' : ''}`}
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
        >
          Items ({items.length})
          <span className="match-items-caret" aria-hidden="true">
            {open ? '▴' : '▾'}
          </span>
        </button>
      </div>
      {open ? <PlayerItems items={items} /> : null}
    </li>
  )
}

function TeamBoard({ team, players }) {
  return (
    <div className="board">
      <header className="board-head">
        <span className="eyebrow">{teamLabel(team.team)}</span>
        <span className={`board-result${team.won ? ' is-win' : ' is-loss'}`}>
          {team.won ? 'Sieg' : 'Niederlage'}
        </span>
      </header>
      <div className="match-row match-row--head" aria-hidden="true">
        <span>Spieler</span>
        <span>Held</span>
        <span className="is-num">K / D / A</span>
        <span className="is-num">GPM</span>
        <span className="is-num">Net Worth</span>
        <span className="is-num">LH / D</span>
        <span className="is-num">Lvl</span>
        <span className="is-end">Rang</span>
        <span />
      </div>
      <ul className="board-list">
        {players.map((player) => (
          <PlayerRow key={player.account_id} player={player} />
        ))}
      </ul>
    </div>
  )
}

const COMPARE_ROWS = [
  { key: 'kills', label: 'Kills', digits: 0 },
  { key: 'deaths', label: 'Deaths', digits: 0, lowerIsBetter: true },
  { key: 'assists', label: 'Assists', digits: 0 },
  { key: 'net_worth', label: 'Net Worth', digits: 0 },
  { key: 'avg_gpm', label: 'Ø GPM', digits: 0 },
  { key: 'last_hits', label: 'Last Hits', digits: 0 },
  { key: 'denies', label: 'Denies', digits: 0 },
]

function TeamCompare({ teams }) {
  if (teams.length !== 2) return null
  const [left, right] = teams
  return (
    <div className="table-wrap">
      <table className="table table--compare">
        <thead>
          <tr>
            <th scope="col">{teamLabel(left.team)}</th>
            <th scope="col" className="is-num">
              Kennzahl
            </th>
            <th scope="col" className="is-num">
              {teamLabel(right.team)}
            </th>
          </tr>
        </thead>
        <tbody>
          {COMPARE_ROWS.map((row) => {
            const a = left[row.key]
            const b = right[row.key]
            const aBetter = row.lowerIsBetter ? a < b : a > b
            const bBetter = row.lowerIsBetter ? b < a : b > a
            return (
              <tr key={row.key}>
                <td className={`is-num num${aBetter ? ' is-better' : ''}`}>
                  {fmtDecimal(a, row.digits)}
                </td>
                <td className="is-num eyebrow">{row.label}</td>
                <td className={`is-num num${bBetter ? ' is-better' : ''}`}>
                  {fmtDecimal(b, row.digits)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function Match() {
  const { matchId } = useParams()
  const { data, error, loading } = useApi(`/matches/${matchId}`)

  if (loading) return <p className="state">Lade Match ...</p>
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

  const match = data.match
  const players = data.players
  const teams = data.teams ?? []
  const teamBadges = {
    Team0: match.average_badge_team0,
    Team1: match.average_badge_team1,
  }
  const winner = match.winning_team
  const modeParts = [match.match_mode, match.game_mode].filter(Boolean)

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Match · {modeParts.join(' · ')}</span>
        <h1 className="page-title display">Match {data.match_id}</h1>
        <p className="page-lede num">
          {fmtDateTime(match.start_time)} · {fmtDuration(match.duration_s)} Minuten
          {winner ? ` · Sieger ${teamLabel(winner)}` : ''}
          {match.ranked_type && match.ranked_type !== 'Invalid' ? ` · ${match.ranked_type}` : ''}
        </p>
      </header>

      <div className="team-grid">
        {teams.map((team) => (
          <TeamSummary key={team.team} team={team} badge={teamBadges[team.team]} />
        ))}
      </div>

      {teams.length === 2 ? (
        <Panel eyebrow="Teamvergleich" title="Werte gegenüber">
          <TeamCompare teams={teams} />
        </Panel>
      ) : null}

      {teams.map((team) => {
        const teamPlayers = players.filter((player) => player.side === team.team)
        return (
          <Panel
            key={team.team}
            eyebrow={team.won ? 'Sieg' : 'Niederlage'}
            title={`Aufstellung ${teamLabel(team.team)}`}
          >
            <TeamBoard team={team} players={teamPlayers} />
          </Panel>
        )
      })}
    </div>
  )
}
