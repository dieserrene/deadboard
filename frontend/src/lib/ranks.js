// Deadlock rank badges encode tier and subrank as `tier * 10 + subrank`
// (https://api.deadlock-api.com/v1/assets/ranks). Tier 0 is Obscurus, 11 Eternus.
export const SUBRANKS = ['I', 'II', 'III', 'IV', 'V', 'VI']

const MAX_TIER = 11

export function decodeRankBadge(badge) {
  if (!badge) return null
  const tier = Math.floor(badge / 10)
  const subrank = badge % 10
  if (tier > MAX_TIER || !SUBRANKS[subrank - 1]) return null
  return { tier, subrank }
}

export function rankLabel(badge, ranks) {
  const info = decodeRankBadge(badge)
  if (!info) return 'Unranked'
  const tier = (ranks ?? []).find((entry) => entry.tier === info.tier)
  const name = tier?.name ?? `Badge ${badge}`
  return `${name} ${SUBRANKS[info.subrank - 1]}`
}
