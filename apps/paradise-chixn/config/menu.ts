/**
 * Paradise Chixn launch menu — single source of truth for the site.
 *
 * Mirrors the "Recommended launch menu" on the owner's menu card.
 * Built for one truck: charbroiler + flat top (no smoker), one protein
 * (boneless thigh), cup drinks only until the processing permit clears.
 */

export type BowlStyle = {
  id: 'green-chile-lemon-pepper' | 'jerk' | 'bbq' | 'southern-creole'
  name: string
  blurb: string
  sauce: string
  photo: string
  photoAlt: string
}

export const BOWL_BASE =
  'Boneless thigh marinated in citrus-garlic mojo and fire-grilled, over cilantro-lime or Rojo rice with pinto or black beans, pickled onion, tomato, onion and lime.'

export const BOWL_STYLES: BowlStyle[] = [
  {
    id: 'green-chile-lemon-pepper',
    name: 'Green Chile Lemon Pepper',
    blurb: 'Lemon-pepper grilled thigh with a green chile butter finish.',
    sauce: 'Green Chile Lemon Pepper',
    photo: '/photos/green-chile-lemon-pepper-bowl.webp',
    photoAlt: 'Green chile lemon pepper chicken bowl with rice, beans, pickled onion and lime',
  },
  {
    id: 'jerk',
    name: 'Jerk',
    blurb: 'Island-spiced grilled thigh with sweet heat.',
    sauce: 'Jerk Honey Butter',
    photo: '/photos/jerk-bowl.webp',
    photoAlt: 'Jerk chicken bowl with rice, beans, pickled onion and lime',
  },
  {
    id: 'bbq',
    name: 'BBQ',
    blurb: 'Grilled thigh glazed right off the flat top.',
    sauce: 'Blueberry BBQ',
    photo: '/photos/bbq-bowl.webp',
    photoAlt: 'BBQ glazed chicken bowl with rice, beans, pickled onion and lime',
  },
  {
    id: 'southern-creole',
    name: 'Southern Creole',
    blurb: 'Creole-rubbed grilled thigh, tangy and peppery.',
    sauce: 'Texas Tea',
    photo: '/photos/southern-creole-bowl.webp',
    photoAlt: 'Southern Creole chicken bowl with rice, beans, pickled onion and lime',
  },
]

export const SAUCES = BOWL_STYLES.map(s => s.sauce)

export type PricedItem = { name: string; detail?: string; price: number }

export const SIZES: PricedItem[] = [
  { name: 'Regular', detail: '4 oz chixn, 1 oz sauce', price: 10 },
  { name: 'Big', detail: '6 oz chixn, 1.5 oz sauce', price: 13 },
]

export const TOSS: PricedItem = { name: 'Chixn Toss', detail: '6 oz grilled chixn tossed in 2 oz of any sauce. No sides.', price: 10 }

export const EXTRAS: PricedItem[] = [
  { name: 'Extra sauce', detail: '2 oz', price: 1 },
  { name: 'Extra chixn', detail: '2 oz', price: 3 },
]

export const DRINKS: PricedItem[] = [
  { name: 'House Sweet Tea', detail: '16 oz cup', price: 4 },
  { name: 'Blueberry Lemonade', detail: '16 oz cup', price: 4 },
  { name: 'Jamaica (hibiscus)', detail: '16 oz cup', price: 4 },
]

export const COMBOS: PricedItem[] = [
  { name: 'Regular combo', detail: 'Regular bowl + any 16 oz drink', price: 13 },
  { name: 'Big combo', detail: 'Big bowl + any 16 oz drink', price: 16 },
]

export const SAUCE_SWAP_NOTE = 'Any sauce can swap onto any style at no charge.'
export const PRICE_NOTE = 'Prices subject to change.'

export const usd = (n: number) => `$${n}`
