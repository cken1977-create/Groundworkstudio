/**
 * Paradise Chixn launch menu — single source of truth for the site.
 *
 * Mirrors the "Recommended launch menu" on the owner's menu card.
 * Built for one truck: charbroiler + flat top (no smoker), cup drinks
 * only until the processing permit clears. Yogurt sauces, sides, and
 * weekend specials come from the Dec 2 board.
 */

import { photo, type MenuPhoto, type PhotoId } from './photos.ts'

export type BowlStyle = {
  id: PhotoId
  name: string
  blurb: string
  sauce: string
  yogurt: string
  photo: MenuPhoto
  weekend?: boolean
}

export const BOWL_BASE =
  'Boneless thigh marinated in citrus-garlic mojo and fire-grilled, over cilantro-lime or Rojo rice with pinto or black beans, pickled onion, tomato, onion and lime, plus one signature sauce and a 2 oz yogurt drizzle.'

export const BOWL_STYLES: BowlStyle[] = [
  {
    id: 'mojo',
    photo: photo('mojo'),
    name: 'Mojo',
    blurb: 'Citrus-garlic grilled thigh with a mojo finish.',
    sauce: 'Citrus-garlic mojo',
    yogurt: 'Smoked Pecan, or pepita if you want chile',
  },
  {
    id: 'green-chile-lemon-pepper',
    photo: photo('green-chile-lemon-pepper'),
    name: 'Green Chile Lemon Pepper',
    blurb: 'Lemon-pepper grilled thigh with a green chile butter finish.',
    sauce: 'Green Chile Lemon Pepper',
    yogurt: 'Smoked Pecan',
  },
  {
    id: 'bbq',
    photo: photo('bbq'),
    name: 'BBQ',
    blurb: 'Grilled thigh glazed right off the flat top, finished with Blueberry BBQ. Texas Tea swaps on at no charge.',
    sauce: 'Blueberry BBQ',
    yogurt: 'Toasted Pepita, or pecan',
  },
  {
    id: 'jerk',
    photo: photo('jerk'),
    name: 'Jerk',
    blurb: 'Island-spiced grilled thigh with sweet heat.',
    sauce: 'Jerk Honey Butter',
    yogurt: 'Smoked Pecan',
  },
  {
    id: 'southern-creole',
    photo: photo('southern-creole'),
    name: 'Southern Creole',
    blurb: 'Creole-rubbed grilled thigh with a tangy tomato Creole sauce. Best over cilantro-lime rice.',
    sauce: 'Tomato Creole',
    yogurt: 'Benne Seed Creole',
    weekend: true,
  },
  {
    id: 'jambalaya',
    photo: photo('jambalaya'),
    name: 'Chicken & Andouille Jambalaya',
    blurb: 'Grilled thigh and andouille in its own jambalaya rice. Beans, toppings and benne yogurt still come on the bowl. Regular is 5 oz chixn plus 2 oz andouille; Big is 6 oz plus 2.5 oz.',
    sauce: 'Built into the pot',
    yogurt: 'Benne Seed Creole, optional',
    weekend: true,
  },
]

/** Styles marked to run as weekend specials. They stay on the printed menu with the other four. */
export const WEEKEND_STYLES = BOWL_STYLES.filter(s => s.weekend)

export const SIGNATURE_SAUCES = [
  'Texas Tea',
  'Green Chile Lemon Pepper',
  'Blueberry BBQ',
  'Jerk Honey Butter',
] as const

export type YogurtSauce = { id: PhotoId; name: string; blurb: string; costLabel: string }

export const YOGURT_SAUCES: YogurtSauce[] = [
  { id: 'smoked-pecan-yogurt', name: 'Smoked Pecan Yogurt', blurb: 'Toasted pecans, yogurt, lemon, garlic and honey. The default drizzle.', costLabel: 'Lead house yogurt' },
  { id: 'toasted-pepita-green-chile', name: 'Toasted Pepita Green Chile', blurb: 'Roasted pumpkin seeds, Hatch, lime and yogurt. Best on mojo or BBQ — not on Green Chile Lemon Pepper.', costLabel: 'Hatch-and-seed' },
  { id: 'benne-seed-creole', name: 'Benne Seed Creole', blurb: 'Toasted benne (sesame), yogurt, Creole spice and lemon. Default on Southern Creole and jambalaya.', costLabel: 'Toasted sesame' },
]

/** @deprecated use SIGNATURE_SAUCES — kept name avoided so tests are explicit */
export const SAUCES = [...SIGNATURE_SAUCES]

export type PricedItem = { id: PhotoId; name: string; detail?: string; price: number }

export const SIZES: PricedItem[] = [
  { id: 'chixn-bowl', name: 'Regular', detail: '5 oz chixn, signature sauce, 2 oz yogurt', price: 10 },
  { id: 'chixn-bowl', name: 'Big', detail: '6 oz chixn, signature sauce, 2 oz yogurt', price: 13 },
]

export const WEEKEND_PRICES: Record<'southern-creole' | 'jambalaya', { regular: number; big: number }> = {
  'southern-creole': { regular: 10, big: 13 },
  jambalaya: { regular: 13, big: 16 },
}

export const WEEKEND_ITEMS: PricedItem[] = [
  { id: 'southern-creole', name: 'Southern Creole', detail: 'Regular $10 · Big $13. Tomato Creole sauce and benne yogurt. Runs as a weekend special.', price: 10 },
  { id: 'jambalaya', name: 'Chicken & Andouille Jambalaya', detail: 'Regular $13 · Big $16. Its own jambalaya rice; benne yogurt optional. Runs as a weekend special.', price: 13 },
]

export const TOSS: PricedItem = { id: 'chixn-toss', name: 'Chixn Toss', detail: '6 oz grilled chixn tossed in 2 oz of any signature sauce. No sides or yogurt.', price: 10 }

export const EXTRAS: PricedItem[] = [
  { id: 'extra-sauce', name: 'Extra signature sauce', detail: '2 oz', price: 1 },
  { id: 'extra-yogurt', name: 'Extra yogurt sauce', detail: '2 oz', price: 2 },
  { id: 'extra-chixn', name: 'Extra chixn', detail: '2 oz', price: 3 },
]

export const SIDES: PricedItem[] = [
  { id: 'creole-street-corn', name: 'Creole Street Corn', detail: 'Charred corn, Creole butter, pecan yogurt, cotija, lime.', price: 6 },
]

export const DRINKS: PricedItem[] = [
  { id: 'house-sweet-tea', name: 'House Sweet Tea', detail: '16 oz cup', price: 4 },
  { id: 'house-lemonade', name: 'House Lemonade', detail: '16 oz cup', price: 4 },
  { id: 'blueberry-lemonade', name: 'Blueberry Lemonade', detail: '16 oz cup', price: 4 },
  { id: 'jamaica', name: 'Jamaica (hibiscus)', detail: '16 oz cup', price: 4 },
]

/** Sealed house drinks wait on a separate processing permit. Shown on the menu as coming soon. */
export const COMING_SOON_DRINKS = [
  { name: 'Canned or jarred house drinks', detail: 'Coming soon. These need a separate processing permit.' },
]

export const COMBOS: PricedItem[] = [
  { id: 'regular-combo', name: 'Regular combo', detail: 'Regular bowl + any 16 oz drink', price: 13 },
  { id: 'big-combo', name: 'Big combo', detail: 'Big bowl + any 16 oz drink', price: 16 },
]

export const FAMILY_PACK: PricedItem = { id: 'family-pack', name: 'Family pack', detail: 'Feeds about 4. Yogurt and sides are add-ons.', price: 40 }

export const SAUCE_SWAP_NOTE =
  'Every bowl includes a choice of cilantro-lime or Rojo rice, pinto or black beans, toppings, one signature sauce, and a 2 oz yogurt drizzle (default: Smoked Pecan). Any sauce or yogurt can swap at no charge.'
export const PRICE_NOTE = 'Prices subject to change.'

export const usd = (n: number) => `$${n}`

/** Section art (same folder, swap by filename). */
export const SECTION_PHOTOS = {
  bowl: photo('chixn-bowl'),
  lineup: photo('lineup'),
  sauces: photo('sauces'),
  yogurts: photo('yogurts'),
  drinks: photo('drinks'),
}
