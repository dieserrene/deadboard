// Retired hero ids that were renamed into a playable hero. Kali became Vyper,
// hero_testhero was a Calico test entry. Both still ship in the assets list.
export const HERO_ALIASES = { 21: 58, 83: 16 }

export function canonicalHeroId(heroId) {
  return HERO_ALIASES[heroId] ?? heroId
}

// player_selectable is false for every unreleased or retired hero.
export function isSelectable(hero) {
  return hero.player_selectable !== false
}
