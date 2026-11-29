import { defineCustomElement as defineHeroCard } from '@deadlock-api/ui-core/dist/components/dl-hero-card.js'
import { defineCustomElement as defineItemCard } from '@deadlock-api/ui-core/dist/components/dl-item-card.js'

defineHeroCard()
defineItemCard()

export function HeroCard({ heroId, pose = 'default', background = 'color' }) {
  return <dl-hero-card key={heroId} hero-id={heroId} pose={pose} background={background} />
}

export function ItemCard({ itemId, variant }) {
  return <dl-item-card key={itemId} item-id={itemId} variant={variant} />
}
