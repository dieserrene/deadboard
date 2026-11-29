import { Link, useParams } from 'react-router-dom'
import { useApi } from '../api/client'
import HeroPool from '../components/HeroPool'
import ItemBuild from '../components/ItemBuild'
import MatchTable from '../components/MatchTable'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import StatCard from '../components/StatCard'
import { fmtDate, fmtDecimal, fmtDuration, fmtInt, fmtRelative } from '../lib/format'

export default function Player() {
  const { accountId } = useParams()
  const { data, error, loading } = useApi(`/players/${accountId}`)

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

      <Panel eyebrow="Heldenspektrum" title="Hero-Pool">
        <HeroPool heroes={data.heroes} limit={8} />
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
