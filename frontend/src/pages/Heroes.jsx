import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi, useHeroes } from '../api/client'
import Panel from '../components/Panel'
import { HeroCard } from '../components/DeadlockElements'
import { fmtDecimal, fmtInt } from '../lib/format'

const SORTS = [
  { key: 'matches', label: 'Meiste Spiele' },
  { key: 'winrate', label: 'Winrate' },
  { key: 'players', label: 'Meiste Spieler' },
  { key: 'name', label: 'Name' },
]

export default function Heroes() {
  const { data, error, loading } = useApi('/heroes')
  const { selectable } = useHeroes()
  const [sort, setSort] = useState('matches')

  const entries = useMemo(() => {
    const stats = new Map((data ?? []).map((entry) => [entry.hero_id, entry]))
    const list = selectable.map((hero) => ({
      hero,
      stats: stats.get(hero.id) ?? null,
    }))
    list.sort((a, b) => {
      if (sort === 'name') return a.hero.name.localeCompare(b.hero.name, 'de')
      const av = a.stats?.[sort] ?? -1
      const bv = b.stats?.[sort] ?? -1
      return bv - av || a.hero.name.localeCompare(b.hero.name, 'de')
    })
    return list
  }, [data, selectable, sort])

  if (loading) return <p className="state">Lade Helden …</p>
  if (error) {
    return (
      <div className="state state--error">
        <p className="state-title">Keine Heldendaten</p>
        <p className="state-body">{error.message}</p>
      </div>
    )
  }

  const played = entries.filter((entry) => entry.stats).length

  return (
    <div className="page">
      <header className="page-head">
        <span className="eyebrow">Helden · Übersicht</span>
        <h1 className="page-title display">Heldenspektrum</h1>
        <p className="page-lede">
          {played} von {entries.length} Helden im Team gespielt. Wähle einen Helden, um zu
          sehen, wer ihn am stärksten spielt.
        </p>
      </header>

      <Panel
        eyebrow="Alle Helden"
        title="Auswahl"
        actions={
          <label className="select select--inline">
            <span className="eyebrow">Sortierung</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              {SORTS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <div className="hero-grid">
          {entries.map(({ hero, stats }) => (
            <Link
              key={hero.id}
              to={`/heroes/${hero.id}`}
              className={`hero-tile${stats ? '' : ' is-unplayed'}`}
            >
              <HeroCard heroId={hero.id} />
              <span className="hero-tile-name">{hero.name}</span>
              {stats ? (
                <span className="hero-tile-stats num">
                  {fmtInt(stats.matches)} {stats.matches === 1 ? 'Spiel' : 'Spiele'} ·{' '}
                  {fmtDecimal(stats.winrate, 1)} %
                </span>
              ) : (
                <span className="hero-tile-stats hero-tile-stats--empty">nicht gespielt</span>
              )}
              {stats ? (
                <span className="hero-tile-sub num">
                  {stats.players} Spieler
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      </Panel>
    </div>
  )
}
