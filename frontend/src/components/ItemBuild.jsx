import { useHeroes } from '../api/client'
import { fmtDate } from '../lib/format'
import { ItemCard } from './DeadlockElements'

export default function ItemBuild({ build }) {
  const { byId } = useHeroes()
  const items = build.items ?? []
  const hero = byId.get(build.hero_id)

  return (
    <article className="build">
      <header className="build-head">
        <span className="build-date num">{fmtDate(build.start_time)}</span>
        <span className="build-hero">{hero?.name ?? `Held ${build.hero_id}`}</span>
        <span className={`build-result${build.won ? ' is-win' : ' is-loss'}`}>
          {build.won ? 'Sieg' : 'Niederlage'}
        </span>
        {build.hero_build_id ? (
          <span className="build-id num">Build #{build.hero_build_id}</span>
        ) : null}
        <span className="build-count num">{items.length} Items</span>
      </header>
      <div className="build-items">
        {items.length ? (
          items.map((itemId, index) => <ItemCard key={`${itemId}-${index}`} itemId={itemId} />)
        ) : (
          <span className="empty">Keine Items erfasst.</span>
        )}
      </div>
    </article>
  )
}
