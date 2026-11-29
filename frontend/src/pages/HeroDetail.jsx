import { Link, useParams } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import { HeroCard } from '../components/DeadlockElements'
import Panel from '../components/Panel'
import StatCard from '../components/StatCard'
import WinrateBar from '../components/WinrateBar'
import { canonicalHeroId } from '../lib/heroes'
import { fmtDecimal, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

const METRICS = [
  { key: 'winrate', label: 'Winrate', digits: 1, suffix: ' %' },
  { key: 'kda', label: 'KDA', digits: 2 },
  { key: 'avg_kills', label: 'Ø Kills', digits: 1 },
  { key: 'avg_deaths', label: 'Ø Deaths', digits: 1 },
  { key: 'avg_assists', label: 'Ø Assists', digits: 1 },
  { key: 'avg_gpm', label: 'Ø GPM', digits: 0 },
  { key: 'avg_net_worth', label: 'Ø Net Worth', digits: 0 },
  { key: 'avg_last_hits', label: 'Ø Last Hits', digits: 0 },
  { key: 'avg_denies', label: 'Ø Denies', digits: 1 },
]

export default function HeroDetail() {
  const { heroId } = useParams()
  const canonicalId = canonicalHeroId(Number(heroId))
  const { data, error, loading } = useApi(`/heroes/${canonicalId}`)
  const { byId } = useHeroes()
  const hero = byId.get(canonicalId)

  if (loading) return <p className="state">Lade Heldenstatistik …</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Held nicht verfügbar</p>
        <p className="state-body">{error.message}</p>
        <Link className="state-link" to="/heroes">
          Zurück zur Heldenübersicht
        </Link>
      </div>
    )
  }

  const players = data.players
  const team = data.team
  const minMatches = data.min_matches ?? 5
  const ranked = players.filter((player) => player.qualified)
  const unranked = players.filter((player) => !player.qualified)
  const best = ranked[0]

  return (
    <div className="page">
      <header className="hero-head">
        <HeroCard heroId={canonicalId} />
        <div className="hero-head-body">
          <span className="eyebrow">Held · Rangliste</span>
          <h1 className="page-title display">{hero?.name ?? `Held ${canonicalId}`}</h1>
          <p className="page-lede">
            {team.matches
              ? `${fmtInt(team.matches)} Spiele im Team, ${fmtInt(team.players)} Spieler.${
                  best
                    ? ` Beste Bewertung: ${best.personaname ?? best.account_id}.`
                    : ` Noch niemand mit mindestens ${minMatches} Spielen.`
                }`
              : 'Dieser Held wurde im Team noch nicht gespielt.'}
          </p>
          <Link className="state-link" to="/heroes">
            Alle Helden
          </Link>
        </div>
      </header>

      <div className="stat-row">
        <StatCard label="Spiele" value={fmtInt(team.matches)} hint={`${fmtInt(team.wins)} Siege`} />
        <StatCard
          label="Winrate"
          value={`${fmtDecimal(team.winrate, 1)} %`}
          tone={team.winrate >= 50 ? 'good' : 'bad'}
        />
        <StatCard label="Spieler" value={fmtInt(team.players)} hint="im Team" />
        <StatCard label="Ø Dauer" value={fmtDuration(team.avg_duration)} hint="pro Match" />
      </div>

      <Panel eyebrow="Rangliste" title="Wer spielt ihn am besten?">
        {ranked.length ? (
          <div className="table-wrap">
            <table className="table table--ledger table--hero">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Spieler</th>
                  <th scope="col">Bewertung</th>
                  <th scope="col">Winrate</th>
                  {METRICS.slice(1).map((metric) => (
                    <th key={metric.key} scope="col" className="is-num">
                      {metric.label}
                    </th>
                  ))}
                  <th scope="col" className="is-num">
                    Spiele
                  </th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((player) => (
                  <tr key={player.account_id}>
                    <td className="num hero-rank">{player.rank}</td>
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
                          <span className="ledger-sub num">
                            zuletzt {fmtRelative(player.last_match)}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <span className="score">
                        <span className="score-track" aria-hidden="true">
                          <span className="score-fill" style={{ width: `${player.score}%` }} />
                        </span>
                        <span className="score-value num">{fmtDecimal(player.score, 1)}</span>
                      </span>
                    </td>
                    <td>
                      <WinrateBar value={player.winrate} width={70} />
                    </td>
                    {METRICS.slice(1).map((metric) => (
                      <td key={metric.key} className="is-num num">
                        {fmtDecimal(player[metric.key], metric.digits)}
                        {metric.suffix ?? ''}
                      </td>
                    ))}
                    <td className="is-num num">{fmtInt(player.matches)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">
            {players.length
              ? `Noch niemand mit mindestens ${minMatches} Spielen auf diesem Helden.`
              : 'Noch keine Spiele mit diesem Helden.'}
          </p>
        )}
      </Panel>

      {unranked.length ? (
        <Panel
          eyebrow={`Unter ${minMatches} Spielen`}
          title="Zu wenige Spiele für eine Bewertung"
        >
          <div className="table-wrap">
            <table className="table table--ledger table--hero">
              <thead>
                <tr>
                  <th scope="col">Spieler</th>
                  <th scope="col">Winrate</th>
                  <th scope="col" className="is-num">
                    KDA
                  </th>
                  <th scope="col" className="is-num">
                    Ø GPM
                  </th>
                  <th scope="col" className="is-num">
                    Ø Net Worth
                  </th>
                  <th scope="col" className="is-num">
                    Spiele
                  </th>
                </tr>
              </thead>
              <tbody>
                {unranked.map((player) => (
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
                          <span className="ledger-sub num">
                            zuletzt {fmtRelative(player.last_match)}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      <WinrateBar value={player.winrate} width={70} />
                    </td>
                    <td className="is-num num">{fmtDecimal(player.kda, 2)}</td>
                    <td className="is-num num">{fmtDecimal(player.avg_gpm, 0)}</td>
                    <td className="is-num num">{fmtDecimal(player.avg_net_worth, 0)}</td>
                    <td className="is-num num">{fmtInt(player.matches)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <Panel eyebrow="Gewichtung" title="Wie die Bewertung entsteht">
        <p className="panel-prose">
          Jede Kennzahl wird innerhalb der Spieler auf 0–100 normalisiert und gewichtet
          summiert: Winrate 40 %, KDA 20 %, GPM 15 %, Net Worth 10 %, Last Hits 10 %, Denies
          5 %. Die Winrate wird vorher mit vier Spielen bei 50 % gedämpft, damit wenige Spiele
          keine Spitzenwerte erzeugen. In die Rangliste kommen nur Spieler mit mindestens{' '}
          {minMatches} Spielen auf diesem Helden — darunter schwankt die Winrate zu stark, um
          aussagekräftig zu sein.
        </p>
      </Panel>
    </div>
  )
}
