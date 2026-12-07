/**
 * MENU PHOTOS — one image per menu item, all in /public/menu-photos/.
 *
 * The current images are TEMPORARY generated placeholders. To use a real
 * photo, overwrite the file with the same name (keep the .webp extension,
 * any size; landscape around 4:3 crops best). No code change needed.
 *
 *   public/menu-photos/<id>.webp
 *
 * Daily styles:  mojo, green-chile-lemon-pepper, jerk, bbq
 * Weekends:      southern-creole, jambalaya
 * Bowl / toss:   chixn-bowl, chixn-toss
 * Yogurt sauces: smoked-pecan-yogurt, toasted-pepita-green-chile, benne-seed-creole
 * Extras:        extra-sauce, extra-yogurt, extra-chixn
 * Sides:         hatch-green-chile-mac, creole-street-corn
 * Drinks:        house-sweet-tea, blueberry-lemonade, jamaica
 * Combos / pack: regular-combo, big-combo, family-pack
 * Section art:   lineup (home hero), sauces, drinks, yogurts
 */

export const MENU_PHOTO_DIR = '/menu-photos'

export const PHOTO_ALT = {
  mojo: 'Mojo chixn bowl',
  'green-chile-lemon-pepper': 'Green Chile Lemon Pepper chixn bowl',
  jerk: 'Jerk chixn bowl',
  bbq: 'BBQ chixn bowl',
  'southern-creole': 'Southern Creole chixn bowl',
  jambalaya: 'Chicken and andouille jambalaya',
  'chixn-bowl': 'Fire-grilled mojo chixn bowl over rice',
  'chixn-toss': 'Chixn Toss: grilled chixn tossed in sauce with a sauce cup',
  'smoked-pecan-yogurt': 'Smoked Pecan Yogurt sauce',
  'toasted-pepita-green-chile': 'Toasted Pepita Green Chile yogurt sauce',
  'benne-seed-creole': 'Benne Seed Creole yogurt sauce',
  'extra-sauce': 'House sauces in cups',
  'extra-yogurt': 'Yogurt sauces in cups',
  'extra-chixn': 'Fire-grilled chixn thigh',
  'hatch-green-chile-mac': 'Hatch Green Chile Mac & Cheese',
  'creole-street-corn': 'Creole Street Corn with cotija and lime',
  'house-sweet-tea': 'House Sweet Tea in a 16 oz cup',
  'blueberry-lemonade': 'Blueberry Lemonade in a 16 oz cup',
  jamaica: 'Jamaica (hibiscus) in a 16 oz cup',
  'regular-combo': 'Regular combo: chixn bowl with a 16 oz drink',
  'big-combo': 'Big combo: chixn bowl with a 16 oz drink',
  'family-pack': 'Family pack of chixn bowls',
  lineup: 'Paradise Chixn bowls lined up on the counter',
  sauces: 'House sauces in cups next to grilled chixn',
  yogurts: 'Yogurt sauces in cups next to grilled chixn',
  drinks: 'House drinks in 16 oz cups on the truck counter',
} as const

export type PhotoId = keyof typeof PHOTO_ALT
export type MenuPhoto = { id: PhotoId; src: string; alt: string }

export const PHOTO_IDS = Object.keys(PHOTO_ALT) as PhotoId[]

export const photo = (id: PhotoId): MenuPhoto => ({ id, src: `${MENU_PHOTO_DIR}/${id}.webp`, alt: PHOTO_ALT[id] })
