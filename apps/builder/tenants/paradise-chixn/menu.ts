/**
 * Paradise Chixn: the master menu (Dec 6, 2026), single source of truth for the site.
 * Mirrors the owner's "Menu & Price Card". Prices marked "*" on the card are assumed costs there;
 * the customer sees plain prices. Built for one truck: charbroiler and flat top (no smoker), cup
 * drinks only until the processing permit clears.
 *
 * Every menu item has an `id`, and its photo is photos/<id>.webp in this folder.
 */
export type Item = {
  id: string
  name: string
  description?: string
  price?: string
  prices?: { label: string; price: string }[]
  availability?: string
  comingSoon?: boolean
  /** True when the item has no photo of its own (shown as text). */
  noPhoto?: boolean
}
export type Choice = { label: string; pick: 'one' | 'any'; options: { name: string; description?: string }[]; default?: string }
export type Category = { name: string; note?: string; choices?: Choice[]; items: Item[] }

const sizes = (regular: string, big: string) => [
  { label: 'Regular · 5 oz', price: regular },
  { label: 'Big · 6 oz', price: big },
]

export const YOGURTS = [
  { id: 'smoked-pecan-yogurt', name: 'Smoked Pecan Yogurt', description: 'Toasted pecans, yogurt, lemon, garlic and honey. The default drizzle.' },
  { id: 'toasted-pepita-green-chile', name: 'Toasted Pepita Green Chile', description: 'Roasted pumpkin seeds, Hatch, lime and yogurt. Best on mojo or BBQ, not on Green Chile Lemon Pepper.' },
  { id: 'benne-seed-creole', name: 'Benne Seed Creole', description: 'Toasted benne (sesame), yogurt, Creole spice and lemon. Default on Southern Creole and jambalaya.' },
] as const

export const SIGNATURE_SAUCES = ['Texas Tea', 'Green Chile Lemon Pepper', 'Blueberry BBQ', 'Jerk Honey Butter'] as const

export const DEFAULT_YOGURT = 'Smoked Pecan Yogurt'

export const MENU: Category[] = [
  {
    name: 'Chixn Bowls',
    note: 'Boneless thigh, marinated in citrus-garlic mojo and fire-grilled to order. Any sauce or yogurt swaps at no charge. Southern Creole and jambalaya run as weekend specials and stay on the menu.',
    choices: [
      { label: 'Rice', pick: 'one', options: [{ name: 'Cilantro-lime rice' }, { name: 'Rojo rice' }] },
      { label: 'Beans', pick: 'one', options: [{ name: 'Pinto beans' }, { name: 'Black beans' }] },
      { label: 'Toppings', pick: 'any', options: [{ name: 'Limes' }, { name: 'Tomato' }, { name: 'Onion' }, { name: 'Pickled onions' }] },
      { label: 'Signature sauce', pick: 'one', options: SIGNATURE_SAUCES.map((name) => ({ name })) },
      { label: 'Yogurt sauce, 2 oz', pick: 'one', default: DEFAULT_YOGURT, options: YOGURTS.map((y) => ({ name: y.name, description: y.description })) },
    ],
    items: [
      { id: 'mojo', name: 'Mojo', description: 'Citrus-garlic grilled thigh with a mojo finish. Yogurt: Smoked Pecan, or pepita if you want chile.', prices: sizes('$10', '$13') },
      { id: 'green-chile-lemon-pepper', name: 'Green Chile Lemon Pepper', description: 'Lemon-pepper grilled thigh with a green chile butter finish. Sauce: Green Chile Lemon Pepper. Yogurt: Smoked Pecan.', prices: sizes('$10', '$13') },
      { id: 'bbq', name: 'BBQ', description: 'Grilled thigh glazed right off the flat top, finished with Blueberry BBQ. Texas Tea swaps on at no charge. Yogurt: Toasted Pepita, or pecan.', prices: sizes('$10', '$13') },
      { id: 'jerk', name: 'Jerk', description: 'Island-spiced grilled thigh with sweet heat. Sauce: Jerk Honey Butter. Yogurt: Smoked Pecan.', prices: sizes('$10', '$13') },
      { id: 'southern-creole', name: 'Southern Creole', description: 'Creole-rubbed grilled thigh with a tangy tomato Creole sauce. Best over cilantro-lime rice. Yogurt: Benne Seed Creole.', prices: sizes('$10', '$13'), availability: 'Weekends' },
      { id: 'jambalaya', name: 'Chicken & Andouille Jambalaya', description: 'Grilled thigh and andouille in its own jambalaya rice. Beans, toppings and benne yogurt still come on the bowl. Regular is 5 oz chixn plus 2 oz andouille; Big is 6 oz plus 2.5 oz.', prices: sizes('$13', '$16'), availability: 'Weekends' },
    ],
  },
  {
    name: 'Signature sauces',
    note: 'One signature sauce comes with every bowl. Extra signature sauce is $1.',
    items: SIGNATURE_SAUCES.map((name) => ({ id: `sauce-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, name, price: 'Included', noPhoto: true })),
  },
  {
    name: 'Yogurt sauces',
    note: 'One 2 oz drizzle is included with every bowl. Default is Smoked Pecan.',
    items: YOGURTS.map((y) => ({ id: y.id, name: y.name, description: y.description, price: 'Included' })),
  },
  {
    name: 'Sides',
    note: 'Corn lives here, not in the bowl.',
    items: [{ id: 'creole-street-corn', name: 'Creole Street Corn', description: 'Charred corn, Creole butter, pecan yogurt, cotija, lime.', price: '$6' }],
  },
  {
    name: 'Chixn Toss',
    items: [{ id: 'chixn-toss', name: 'Chixn Toss', description: '6 oz grilled chixn tossed in 2 oz of any signature sauce. No sides or yogurt.', price: '$10' }],
  },
  {
    name: 'Extras',
    items: [
      { id: 'extra-sauce', name: 'Extra signature sauce', description: '2 oz', price: '$1' },
      { id: 'extra-yogurt', name: 'Extra yogurt sauce', description: '2 oz', price: '$2' },
      { id: 'extra-chixn', name: 'Extra chixn', description: '2 oz', price: '$3' },
    ],
  },
  {
    name: 'Cold cups',
    note: 'Fresh house drinks in 16 oz cups.',
    items: [
      { id: 'house-sweet-tea', name: 'House Sweet Tea', description: '16 oz cup', price: '$4' },
      { id: 'house-lemonade', name: 'House Lemonade', description: '16 oz cup', price: '$4' },
      { id: 'blueberry-lemonade', name: 'Blueberry Lemonade', description: '16 oz cup', price: '$4' },
      { id: 'jamaica', name: 'Jamaica (hibiscus)', description: '16 oz cup', price: '$4' },
      { id: 'canned-jarred-drinks', name: 'Canned or jarred house drinks', description: 'These need a separate processing permit.', comingSoon: true, noPhoto: true },
    ],
  },
  {
    name: 'Combos',
    items: [
      { id: 'regular-combo', name: 'Regular combo', description: 'Regular bowl + any 16 oz drink', price: '$13' },
      { id: 'big-combo', name: 'Big combo', description: 'Big bowl + any 16 oz drink', price: '$16' },
      { id: 'family-pack', name: 'Family pack', description: 'Feeds about 4. Yogurt and sides are add-ons.', price: '$40' },
    ],
  },
]

export const PRICE_NOTE = 'Prices subject to change.'
