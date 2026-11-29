import { Link } from 'react-router-dom'
import { useHeroes } from '../api/client'
import { fmtDate, fmtDuration, fmtInt } from '../lib/format'

export default function MatchTable({ matches, showPlayer = false }) {
  const { byId } = useHeroes()
  const list = matches ?? []

  if (!list.length) {
    return <p className="empty">Keine Matches gefunden.</p>
  }

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Ergebnis</th>
            <th scope="col">Held</th>
            {showPlayer ? <th scope="col">Spieler</th> : null}
            <th scope="col" className="is-num">
              K / D / A
            </th>
            <th scope="col" className="is-num">
              Net Worth
            </th>
            <th scope="col" className="is-num">
              LH / D
            </th>
            <th scope="col" className="is-num">
              Dauer
            </th>
            <th scope="col" className="is-num">
              Datum
            </th>
          </tr>
        </thead>
        <tbody>
          {list.map((match) => {
            const hero = byId.get(match.hero_id)
            return (
              <tr key={`${match.match_id}-${match.account_id ?? ''}`}>
                <td>
                  <span className={`result${match.won ? ' is-win' : ' is-loss'}`}>
                    {match.won ? 'Sieg' : 'Niederlage'}
                  </span>
                </td>
                <td>
                  <Link to={`/matches/${match.match_id}`} className="hero-cell">
                    {hero?.images?.icon_hero_card_webp ? (
                      <img className="hero-thumb" src={hero.images.icon_hero_card_webp} alt="" loading="lazy" />
                    ) : null}
                    <span>{hero?.name ?? `Held ${match.hero_id}`}</span>
                  </Link>
                </td>
                {showPlayer ? (
                  <td>
                    <Link to={`/players/${match.account_id}`} className="player-cell">
                      {match.personaname ?? match.account_id}
                    </Link>
                  </td>
                ) : null}
                <td className="is-num num">
                  {match.kills} / {match.deaths} / {match.assists}
                </td>
                <td className="is-num num">{fmtInt(match.net_worth)}</td>
                <td className="is-num num">
                  {match.last_hits} / {match.denies}
                </td>
                <td className="is-num num">{fmtDuration(match.duration_s)}</td>
                <td className="is-num num">{fmtDate(match.start_time)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
