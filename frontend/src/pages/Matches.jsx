import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import Panel from '../components/Panel'
import RankBadge from '../components/RankBadge'
import { fmtDateTime, fmtDuration, fmtInt } from '../lib/format'

const EMPTY = {
  q: '',
  account_id: '',
  hero_id: '',
  match_mode: '',
  game_mode: '',
  won: '',
  party: '',
  from: '',
  to: '',
}

const LIMIT = 25

function MatchCard({ match, byId }) {
  return (
    <article className="match-search-card">
      <header className="match-search-head">
        <Link to={`/matches/${match.match_id}`} className="match-search-id">
          Match {match.match_id}
        </Link>
        <span className="match-search-meta">
          {fmtDateTime(match.start_time)} · {fmtDuration(match.duration_s)}
          {match.match_mode ? ` · ${match.match_mode}` : ''}
          {match.game_mode ? ` · ${match.game_mode}` : ''}
        </span>
        {match.average_badge ? <RankBadge badge={match.average_badge} size="sm" /> : null}
      </header>
      <div className="match-search-players">
        {(match.players ?? []).map((player) => {
          const hero = byId.get(player.hero_id)
          return (
            <Link
              key={player.account_id}
              to={`/players/${player.account_id}`}
              className={`match-search-player${player.won ? ' is-win' : ' is-loss'}`}
            >
              {player.avatarfull ? (
                <img
                  className="match-search-avatar"
                  src={player.avatarfull}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span className="match-search-avatar match-search-avatar--empty" aria-hidden="true" />
              )}
              <span className="match-search-name">
                {player.personaname ?? player.account_id}
              </span>
              <span className="match-search-hero">
                {hero?.name ?? `Held ${player.hero_id}`}
              </span>
              <span className="match-search-kda num">
                {player.kills} / {player.deaths} / {player.assists}
              </span>
              <span className={`match-search-result${player.won ? ' is-win' : ' is-loss'}`}>
                {player.won ? 'Sieg' : 'Niederlage'}
              </span>
            </Link>
          )
        })}
      </div>
    </article>
  )
}

export default function Matches() {
  const [filters, setFilters] = useState(EMPTY)
  const [applied, setApplied] = useState(EMPTY)
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setApplied(filters)
      setOffset(0)
    }, 300)
    return () => clearTimeout(timer)
  }, [filters])

  const path = useMemo(() => {
    const params = new URLSearchParams()
    if (applied.q.trim()) params.set('q', applied.q.trim())
    if (applied.account_id) params.set('account_id', applied.account_id)
    if (applied.hero_id) params.set('hero_id', applied.hero_id)
    if (applied.match_mode) params.set('match_mode', applied.match_mode)
    if (applied.game_mode) params.set('game_mode', applied.game_mode)
    if (applied.won !== '') params.set('won', applied.won)
    if (applied.party !== '') params.set('party', applied.party)
    if (applied.from) {
      params.set('from', Math.floor(new Date(`${applied.from}T00:00:00`).getTime() / 1000))
    }
    if (applied.to) {
      params.set('to', Math.floor(new Date(`${applied.to}T23:59:59`).getTime() / 1000))
    }
    params.set('limit', String(LIMIT))
    params.set('offset', String(offset))
    return `/matches?${params.toString()}`
  }, [applied, offset])

  const { data, error, loading } = useApi(path)
  const { data: filterData } = useApi('/matches/filters')
  const { data: players } = useApi('/players')
  const { selectable, byId } = useHeroes()

  const update = (key, value) => setFilters((current) => ({ ...current, [key]: value }))
  const reset = () => {
    setFilters(EMPTY)
    setApplied(EMPTY)
    setOffset(0)
  }

  const total = data?.total ?? 0
  const matches = data?.matches ?? []
  const start = total ? offset + 1 : 0
  const end = Math.min(offset + LIMIT, total)

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Match-Suche · Team</span>
        <h1 className="page-title display">Matches finden</h1>
        <p className="page-lede">
          Filtere alle Matches nach Spieler, Held, Modus, Ergebnis, Party und Zeitraum.
          Jeder Treffer zeigt alle Team-Konten, die in dem Match dabei waren.
        </p>
      </header>

      <Panel
        eyebrow="Filter"
        title="Suche eingrenzen"
        actions={
          <button type="button" className="btn-secondary" onClick={reset}>
            Zurücksetzen
          </button>
        }
      >
        <div className="filter-grid">
          <label className="filter-field filter-field--wide">
            <span className="eyebrow">Suche</span>
            <input
              type="search"
              placeholder="Match-ID oder Spielername"
              value={filters.q}
              onChange={(event) => update('q', event.target.value)}
            />
          </label>
          <label className="filter-field">
            <span className="eyebrow">Spieler</span>
            <select
              value={filters.account_id}
              onChange={(event) => update('account_id', event.target.value)}
            >
              <option value="">Alle</option>
              {(players ?? []).map((player) => (
                <option key={player.account_id} value={player.account_id}>
                  {player.personaname ?? player.account_id}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Held</span>
            <select
              value={filters.hero_id}
              onChange={(event) => update('hero_id', event.target.value)}
            >
              <option value="">Alle</option>
              {selectable.map((hero) => (
                <option key={hero.id} value={hero.id}>
                  {hero.name}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Match-Modus</span>
            <select
              value={filters.match_mode}
              onChange={(event) => update('match_mode', event.target.value)}
            >
              <option value="">Alle</option>
              {(filterData?.match_modes ?? []).map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Spielmodus</span>
            <select
              value={filters.game_mode}
              onChange={(event) => update('game_mode', event.target.value)}
            >
              <option value="">Alle</option>
              {(filterData?.game_modes ?? []).map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Ergebnis</span>
            <select value={filters.won} onChange={(event) => update('won', event.target.value)}>
              <option value="">Alle</option>
              <option value="true">Sieg</option>
              <option value="false">Niederlage</option>
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Party</span>
            <select value={filters.party} onChange={(event) => update('party', event.target.value)}>
              <option value="">Alle</option>
              {(filterData?.parties ?? []).map((party) => (
                <option key={party} value={party}>
                  {party === 0 ? 'Solo' : `Party ${party}`}
                </option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="eyebrow">Von</span>
            <input
              type="date"
              value={filters.from}
              onChange={(event) => update('from', event.target.value)}
            />
          </label>
          <label className="filter-field">
            <span className="eyebrow">Bis</span>
            <input
              type="date"
              value={filters.to}
              onChange={(event) => update('to', event.target.value)}
            />
          </label>
        </div>
      </Panel>

      <Panel
        eyebrow="Ergebnisse"
        title={`${fmtInt(total)} Matches`}
        actions={
          total ? (
            <span className="panel-note">
              {start}–{end} von {fmtInt(total)}
            </span>
          ) : null
        }
      >
        {loading ? (
          <p className="empty">Suche läuft ...</p>
        ) : error ? (
          <p className="empty">{error.message}</p>
        ) : matches.length ? (
          <>
            <div className="match-search-list">
              {matches.map((match) => (
                <MatchCard key={match.match_id} match={match} byId={byId} />
              ))}
            </div>
            <div className="pagination">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
                disabled={offset === 0}
              >
                Zurück
              </button>
              <span className="pagination-info num">
                {start}–{end} von {fmtInt(total)}
              </span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setOffset(offset + LIMIT)}
                disabled={offset + LIMIT >= total}
              >
                Weiter
              </button>
            </div>
          </>
        ) : (
          <p className="empty">Keine Matches für diese Filter.</p>
        )}
      </Panel>
    </div>
  )
}
