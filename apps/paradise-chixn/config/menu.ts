/**
 * Paradise Chixn launch menu — single source of truth for the site.
 *
 * Mirrors the "Recommended launch menu" on the owner's menu card.
 * Built for one truck: charbroiler + flat top (no smoker), one protein
 * (boneless thigh), cup drinks only until the processing permit clears.
 */

import { photo, type MenuPhoto, type PhotoId } from './photos.ts'

export type BowlStyle = {
  id: 'green-chile-lemon-pepper' | 'jerk' | 'bbq' | 'southern-creole'
  name: string
  blurb: string
  sauce: string
  photo: MenuPhoto
}

export const BOWL_BASE =
  'Boneless thigh marinated in citrus-garlic mojo and fire-grilled, over cilantro-lime or Rojo rice with pinto or black beans, pickled onion, tomato, onion and lime.'

export const BOWL_STYLES: BowlStyle[] = [
  {
    id: 'green-chile-lemon-pepper',
    photo: photo('green-chile-lemon-pepper'),
    name: 'Green Chile Lemon Pepper',
    blurb: 'Lemon-pepper grilled thigh with a green chile butter finish.',
    sauce: 'Green Chile Lemon Pepper',
  },
  {
    id: 'jerk',
    photo: photo('jerk'),
    name: 'Jerk',
    blurb: 'Island-spiced grilled thigh with sweet heat.',
    sauce: 'Jerk Honey Butter',
  },
  {
    id: 'bbq',
    photo: photo('bbq'),
    name: 'BBQ',
    blurb: 'Grilled thigh glazed right off the flat top.',
    sauce: 'Blueberry BBQ',
  },
  {
    id: 'southern-creole',
    photo: photo('southern-creole'),
    name: 'Southern Creole',
    blurb: 'Creole-rubbed grilled thigh, tangy and peppery.',
    sauce: 'Texas Tea',
  },
]

export const SAUCES = BOWL_STYLES.map(s => s.sauce)

export type PricedItem = { id: PhotoId; name: string; detail?: string; price: number }

export const SIZES: PricedItem[] = [
  { id: 'chixn-bowl', name: 'Regular', detail: '4 oz chixn, 1 oz sauce', price: 10 },
  { id: 'chixn-bowl', name: 'Big', detail: '6 oz chixn, 1.5 oz sauce', price: 13 },
]

export const TOSS: PricedItem = { id: 'chixn-toss', name: 'Chixn Toss', detail: '6 oz grilled chixn tossed in 2 oz of any sauce. No sides.', price: 10 }

export const EXTRAS: PricedItem[] = [
  { id: 'extra-sauce', name: 'Extra sauce', detail: '2 oz', price: 1 },
  { id: 'extra-chixn', name: 'Extra chixn', detail: '2 oz', price: 3 },
]

export const DRINKS: PricedItem[] = [
  { id: 'house-sweet-tea', name: 'House Sweet Tea', detail: '16 oz cup', price: 4 },
  { id: 'blueberry-lemonade', name: 'Blueberry Lemonade', detail: '16 oz cup', price: 4 },
  { id: 'jamaica', name: 'Jamaica (hibiscus)', detail: '16 oz cup', price: 4 },
]

export const COMBOS: PricedItem[] = [
  { id: 'regular-combo', name: 'Regular combo', detail: 'Regular bowl + any 16 oz drink', price: 13 },
  { id: 'big-combo', name: 'Big combo', detail: 'Big bowl + any 16 oz drink', price: 16 },
]

export const SAUCE_SWAP_NOTE = 'Any sauce can swap onto any style at no charge.'
export const PRICE_NOTE = 'Prices subject to change.'

export const usd = (n: number) => `$${n}`


/** Section art (same folder, swap by filename). */
export const SECTION_PHOTOS = {
  bowl: photo('chixn-bowl'),
  lineup: photo('lineup'),
  sauces: photo('sauces'),
  drinks: photo('drinks'),
}
