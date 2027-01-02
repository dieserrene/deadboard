import { NavLink, Link } from 'react-router-dom'
import { RefreshProvider, useApi, useRefresh } from '../api/client'
import { fmtInt, fmtRelative } from '../lib/format'

function RailPlayer({ player }) {
  return (
    <NavLink
      to={`/players/${player.account_id}`}
      className={({ isActive }) => `rail-player${isActive ? ' is-active' : ''}`}
    >
      {player.avatarfull ? (
        <img className="rail-avatar" src={player.avatarfull} alt="" loading="lazy" />
      ) : (
        <span className="rail-avatar rail-avatar--empty" aria-hidden="true" />
      )}
      <span className="rail-player-name">{player.personaname ?? player.account_id}</span>
      <span className="rail-player-count num">{fmtInt(player.matches)}</span>
    </NavLink>
  )
}

function Shell({ children }) {
  const { refresh } = useRefresh()
  const { data: players, refreshing: playersRefreshing } = useApi('/players')
  const { data: health, refreshing: healthRefreshing } = useApi('/health')
  const busy = playersRefreshing || healthRefreshing

  return (
    <div className="shell">
      <aside className="rail">
        <Link to="/" className="brand">
          <span className="brand-mark display">DL</span>
          <span className="brand-text">
            <span className="eyebrow">Team</span>
            <span className="brand-name display">EFS3C</span>
          </span>
        </Link>

        <nav className="rail-nav">
          <NavLink to="/" end className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}>
            Übersicht
          </NavLink>
          <NavLink
            to="/compare"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Vergleich
          </NavLink>
          <NavLink
            to="/heroes"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Helden
          </NavLink>
          <NavLink
            to="/parties"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Duos
          </NavLink>
          <NavLink
            to="/ranks"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Rangverlauf
          </NavLink>
          <NavLink
            to="/records"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Rekorde
          </NavLink>
          <NavLink
            to="/matches"
            end
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Matches
          </NavLink>
          <NavLink
            to="/items"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Items
          </NavLink>
          <NavLink
            to="/sessions"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Sessions
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `rail-link${isActive ? ' is-active' : ''}`}
          >
            Einstellungen
          </NavLink>
        </nav>

        <div className="rail-section">
          <span className="eyebrow">Spieler</span>
          <div className="rail-players">
            {(players ?? []).map((player) => (
              <RailPlayer key={player.account_id} player={player} />
            ))}
          </div>
        </div>

        <div className="rail-foot">
          <span className="eyebrow">Datenbank</span>
          <span className="num rail-foot-value">
            {health ? `${fmtInt(health.matches)} Matches` : '—'}
          </span>
          <span className="rail-foot-note">
            {health?.ok
              ? `Schema v${health.schema_version ?? '—'}`
              : (health?.detail ?? 'Keine Verbindung zur API')}
          </span>
          {health?.last_match ? (
            <span className="rail-foot-note">
              Letztes Match {fmtRelative(health.last_match)}
            </span>
          ) : null}
          <button
            type="button"
            className={`rail-refresh${busy ? ' is-busy' : ''}`}
            onClick={refresh}
            disabled={busy}
          >
            <span className="rail-refresh-icon" aria-hidden="true">
              ↻
            </span>
            {busy ? 'Lädt ...' : 'Aktualisieren'}
          </button>
        </div>
      </aside>

      <main className="main">{children}</main>
    </div>
  )
}

export default function Layout({ children }) {
  return (
    <RefreshProvider>
      <Shell>{children}</Shell>
    </RefreshProvider>
  )
}
