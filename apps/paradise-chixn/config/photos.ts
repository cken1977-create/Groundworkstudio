/**
 * MENU PHOTOS — one image per menu item, all in /public/menu-photos/.
 *
 * The current images are TEMPORARY generated placeholders. To use a real
 * photo, overwrite the file with the same name (keep the .webp extension,
 * any size; landscape around 4:3 crops best). No code change needed.
 *
 *   public/menu-photos/<id>.webp
 *
 * Bowl styles:  green-chile-lemon-pepper, jerk, bbq, southern-creole
 * Bowl / toss:  chixn-bowl, chixn-toss
 * Extras:       extra-sauce, extra-chixn
 * Drinks:       house-sweet-tea, blueberry-lemonade, jamaica
 * Combos:       regular-combo, big-combo
 * Section art:  lineup (home hero), sauces, drinks
 */

export const MENU_PHOTO_DIR = '/menu-photos'

export const PHOTO_ALT = {
  'green-chile-lemon-pepper': 'Green Chile Lemon Pepper chixn bowl',
  jerk: 'Jerk chixn bowl',
  bbq: 'BBQ chixn bowl',
  'southern-creole': 'Southern Creole chixn bowl',
  'chixn-bowl': 'Fire-grilled mojo chixn bowl over rice',
  'chixn-toss': 'Chixn Toss: grilled chixn tossed in sauce with a sauce cup',
  'extra-sauce': 'House sauces in cups',
  'extra-chixn': 'Fire-grilled chixn thigh',
  'house-sweet-tea': 'House Sweet Tea in a 16 oz cup',
  'blueberry-lemonade': 'Blueberry Lemonade in a 16 oz cup',
  jamaica: 'Jamaica (hibiscus) in a 16 oz cup',
  'regular-combo': 'Regular combo: chixn bowl with a 16 oz drink',
  'big-combo': 'Big combo: chixn bowl with a 16 oz drink',
  lineup: 'Paradise Chixn bowls lined up on the counter',
  sauces: 'Four house sauces in cups next to grilled chixn',
  drinks: 'House drinks in 16 oz cups on the truck counter',
} as const

export type PhotoId = keyof typeof PHOTO_ALT
export type MenuPhoto = { id: PhotoId; src: string; alt: string }

export const PHOTO_IDS = Object.keys(PHOTO_ALT) as PhotoId[]

export const photo = (id: PhotoId): MenuPhoto => ({ id, src: `${MENU_PHOTO_DIR}/${id}.webp`, alt: PHOTO_ALT[id] })
