import { useRanks } from '../api/client'
import { rankTier } from '../lib/format'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

export default function RankBadge({ badge, size = 'md' }) {
  const ranks = useRanks()
  const info = rankTier(badge)

  if (!info) {
    return <span className={`rank rank--${size} rank--empty`}>Unranked</span>
  }

  const tier = ranks.find((entry) => entry.tier === info.tier)

  return (
    <span className={`rank rank--${size}`} style={tier ? { '--rank-color': tier.color } : undefined}>
      {tier?.images?.large_webp ? (
        <img className="rank-img" src={tier.images.large_webp} alt="" loading="lazy" />
      ) : null}
      <span className="rank-body">
        <span className="rank-name">{tier?.name ?? `Badge ${badge}`}</span>
        <span className="rank-sub num">
          {ROMAN[info.subrank - 1]} · {badge}
        </span>
      </span>
    </span>
  )
}
