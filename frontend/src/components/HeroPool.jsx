import { useHeroes } from '../api/client'
import { fmtDecimal } from '../lib/format'
import { HeroCard } from './DeadlockElements'

export default function HeroPool({ heroes, limit = 8 }) {
  const { byId } = useHeroes()
  const list = (heroes ?? []).slice(0, limit)

  if (!list.length) {
    return <p className="empty">Noch keine Heldendaten in der Datenbank.</p>
  }

  return (
    <div className="hero-pool">
      {list.map((entry) => {
        const hero = byId.get(entry.hero_id)
        return (
          <figure key={entry.hero_id} className="hero-pool-item">
            <HeroCard heroId={entry.hero_id} />
            <figcaption className="hero-pool-caption">
              <span className="hero-pool-name">{hero?.name ?? `Held ${entry.hero_id}`}</span>
              <span className="hero-pool-meta num">
                {entry.matches} Spiele · {fmtDecimal(entry.winrate, 1)} %
              </span>
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
