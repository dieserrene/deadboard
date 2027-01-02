import { Link, useParams } from 'react-router-dom'
import { useApi } from '../api/client'
import HeroPool from '../components/HeroPool'
import ItemBuild from '../components/ItemBuild'
import MatchTable from '../components/MatchTable'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import RankChart from '../components/RankChart'
import StatCard from '../components/StatCard'
import { PlayerTrendChart } from '../components/TrendChart'
import WinrateBar from '../components/WinrateBar'
import { fmtDate, fmtDecimal, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

function fmtDelta(value) {
  if (value === null || value === undefined) return '—'
  return `${value >= 0 ? '+' : ''}${fmtInt(value)}`
}

export default function Player() {
  const { accountId } = useParams()
  const { data, error, loading } = useApi(`/players/${accountId}`)
  const { data: trend } = useApi(`/players/${accountId}/trend`)
  const { data: partners } = useApi(`/players/${accountId}/partners`)
  const { data: rankHistory } = useApi(`/players/${accountId}/rank-history`)

  if (loading) return <p className="state">Lade Spielerprofil …</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Profil nicht verfügbar</p>
        <p className="state-body">{error.message}</p>
        <Link className="state-link" to="/">
          Zurück zur Übersicht
        </Link>
      </div>
    )
  }

  const player = data.player
  const name = player.personaname ?? player.account_id

  return (
    <div className="page">
      <header className="profile-head">
        {player.avatarfull ? (
          <img className="profile-avatar" src={player.avatarfull} alt="" />
        ) : (
          <span className="profile-avatar profile-avatar--empty" aria-hidden="true" />
        )}
        <div className="profile-id">
          <span className="eyebrow">Spielerprofil</span>
          <h1 className="page-title display">{name}</h1>
          <div className="profile-meta">
            <RankBadge badge={player.rank_badge} />
            <span className="profile-meta-item num">ID {player.account_id}</span>
            <span className="profile-meta-item">Zuletzt {fmtRelative(player.last_match)}</span>
            <span className="profile-meta-item num">seit {fmtDate(player.first_match)}</span>
          </div>
        </div>
      </header>

      <div className="stat-row stat-row--six">
        <StatCard label="Spiele" value={fmtInt(player.matches)} hint={`${fmtInt(player.wins)} Siege`} />
        <StatCard
          label="Winrate"
          value={`${fmtDecimal(player.winrate, 1)} %`}
          tone={player.winrate >= 50 ? 'good' : 'bad'}
        />
        <StatCard label="KDA" value={fmtDecimal(player.kda, 2)} hint="Kills + Assists / Deaths" />
        <StatCard label="Ø GPM" value={fmtInt(player.avg_gpm)} hint="Gold pro Minute" />
        <StatCard label="Ø Net Worth" value={fmtInt(player.avg_net_worth)} hint="Endstand" />
        <StatCard label="Ø Dauer" value={fmtDuration(player.avg_duration)} hint="pro Match" />
      </div>

      <Panel eyebrow="Verlauf" title="Winrate über die Zeit">
        <PlayerTrendChart points={trend?.points} />
      </Panel>

      <Panel eyebrow="Rangverlauf" title="Rang und Fortschritt">
        {rankHistory?.points?.length ? (
          <>
            <RankChart
              series={[
                {
                  account_id: player.account_id,
                  personaname: name,
                  points: rankHistory.points,
                },
              ]}
              height={260}
            />
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Datum</th>
                    <th scope="col">Ergebnis</th>
                    <th scope="col">Rang</th>
                    <th scope="col" className="is-num">
                      Fortschritt
                    </th>
                    <th scope="col" className="is-num">
                      Delta
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...rankHistory.points]
                    .reverse()
                    .slice(0, 10)
                    .map((point) => (
                      <tr key={point.match_id}>
                        <td>
                          <Link to={`/matches/${point.match_id}`} className="num">
                            {fmtDate(point.start_time)}
                          </Link>
                        </td>
                        <td>
                          <span className={`result${point.won ? ' is-win' : ' is-loss'}`}>
                            {point.won ? 'Sieg' : 'Niederlage'}
                          </span>
                        </td>
                        <td>
                          <RankBadge badge={point.badge} size="sm" />
                        </td>
                        <td className="is-num num">
                          {point.flat_progress === null ? '—' : fmtInt(point.flat_progress)}
                        </td>
                        <td
                          className={`is-num num${
                            point.delta > 0
                              ? ' delta-up'
                              : point.delta < 0
                                ? ' delta-down'
                                : ''
                          }`}
                        >
                          {fmtDelta(point.delta)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="empty">
            Noch keine Rangdaten. Rangfortschritt kommt nur aus Ranked-Matches im Dump.
          </p>
        )}
      </Panel>

      <Panel eyebrow="Heldenspektrum" title="Hero-Pool">
        <HeroPool heroes={data.heroes} limit={8} />
      </Panel>

      <Panel eyebrow="Duos" title="Mit wem spielt er?">
        {partners?.length ? (
          <div className="table-wrap">
            <table className="table table--partners">
              <thead>
                <tr>
                  <th scope="col">Partner</th>
                  <th scope="col" className="is-num">
                    Zusammen
                  </th>
                  <th scope="col">Winrate zusammen</th>
                  <th scope="col" className="is-num">
                    Ohne ihn
                  </th>
                  <th scope="col">Winrate ohne ihn</th>
                </tr>
              </thead>
              <tbody>
                {partners.map((partner) => (
                  <tr key={partner.account_id}>
                    <td>
                      <Link to={`/players/${partner.account_id}`} className="ledger-player">
                        {partner.avatarfull ? (
                          <img
                            className="ledger-avatar"
                            src={partner.avatarfull}
                            alt=""
                            loading="lazy"
                          />
                        ) : (
                          <span className="ledger-avatar ledger-avatar--empty" aria-hidden="true" />
                        )}
                        <span className="ledger-name">
                          {partner.personaname ?? partner.account_id}
                        </span>
                      </Link>
                    </td>
                    <td className="is-num num">{fmtInt(partner.together)}</td>
                    <td>
                      <WinrateBar value={partner.winrate_together} width={90} />
                    </td>
                    <td className="is-num num">{fmtInt(partner.matches_without)}</td>
                    <td>
                      <WinrateBar value={partner.winrate_without} width={90} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Keine gemeinsamen Matches mit anderen Team-Konten.</p>
        )}
      </Panel>

      <Panel
        eyebrow="Letzte Einsätze"
        title="Match-History"
        actions={
          <Link className="panel-link" to="/">
            Teamvergleich
          </Link>
        }
      >
        <MatchTable matches={data.matches} />
      </Panel>

      <Panel eyebrow="Ausrüstung" title="Zuletzt genutzte Builds">
        {data.builds.length ? (
          <div className="build-list">
            {data.builds.map((build) => (
              <ItemBuild key={build.match_id} build={build} />
            ))}
          </div>
        ) : (
          <p className="empty">
            Noch keine Build-Daten. Nach dem nächsten Grabber-Lauf mit Schema v2 verfügbar.
          </p>
        )}
      </Panel>
    </div>
  )
}
