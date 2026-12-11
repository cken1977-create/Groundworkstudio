import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUILDER_KITS, assembleDoc, brandFor, lookFor, paragraphs } from '@yakini/kits'
import type { ImageRef, Section, SiteDocContent } from '@yakini/site-schema'
import type { TenantDefinition, TenantPhoto } from '@/lib/tenant/types'
import { MENU, PRICE_NOTE, type Item } from './menu'

/**
 * Paradise Chixn, generated from the food truck kit (Dec 7, 2026; PR replaces #169, which built
 * the same site as a standalone app). The kit supplies the pages, sections, Signature look and
 * layout rhythm; this file supplies only what is Paradise Chixn's own: words, menu, photos, colors.
 *
 * Everything the owner has not confirmed stays empty and the kit hides it: no phone, email, address,
 * hours or stops, no ordering links, no forms, no reviews. Ordering and schedule read "coming soon".
 */
export const SLUG = 'paradise-chixn'
const HERE = dirname(fileURLToPath(import.meta.url))

/** What each photo shows. One photo per menu item (named by item id), plus a few section photos. */
const SECTION_ALT = {
  lineup: 'Paradise Chixn bowls lined up on the counter',
  sauces: 'House sauces in cups next to grilled chixn',
  yogurts: 'Yogurt sauces in cups next to grilled chixn',
  drinks: 'House drinks in 16 oz cups on the truck counter',
  'chixn-bowl': 'Fire-grilled mojo chixn bowl over rice',
} as const
const ITEM_ALT: Record<string, string> = {
  mojo: 'Mojo chixn bowl',
  'green-chile-lemon-pepper': 'Green Chile Lemon Pepper chixn bowl',
  jerk: 'Jerk chixn bowl',
  bbq: 'BBQ chixn bowl',
  'southern-creole': 'Southern Creole chixn bowl',
  jambalaya: 'Chicken and andouille jambalaya',
  'chixn-toss': 'Chixn Toss: grilled chixn tossed in sauce with a sauce cup',
  'smoked-pecan-yogurt': 'Smoked Pecan Yogurt sauce',
  'toasted-pepita-green-chile': 'Toasted Pepita Green Chile yogurt sauce',
  'benne-seed-creole': 'Benne Seed Creole yogurt sauce',
  'extra-sauce': 'House sauces in cups',
  'extra-yogurt': 'Yogurt sauces in cups',
  'extra-chixn': 'Fire-grilled chixn thigh',
  'creole-street-corn': 'Creole Street Corn with cotija and lime',
  'house-sweet-tea': 'House Sweet Tea in a 16 oz cup',
  'house-lemonade': 'House Lemonade in a 16 oz cup',
  'blueberry-lemonade': 'Blueberry Lemonade in a 16 oz cup',
  jamaica: 'Jamaica (hibiscus) in a 16 oz cup',
  'regular-combo': 'Regular combo: chixn bowl with a 16 oz drink',
  'big-combo': 'Big combo: chixn bowl with a 16 oz drink',
  'family-pack': 'Family pack of chixn bowls',
}

/** Items that show a photo (everything but the text-only ones). */
export const MENU_ITEMS: Item[] = MENU.flatMap((c) => c.items)
export const PHOTO_ITEMS = MENU_ITEMS.filter((i) => !i.noPhoto)

export const PHOTOS: readonly TenantPhoto[] = [
  { id: 'logo', file: 'logo.svg', alt: 'Paradise Chixn', placeholder: false },
  ...Object.entries(SECTION_ALT).map(([id, alt]) => ({ id, file: `${id}.webp`, alt, placeholder: true })),
  ...PHOTO_ITEMS.map((i) => ({ id: i.id, file: `${i.id}.webp`, alt: ITEM_ALT[i.id], placeholder: true })),
]

export const BRAND = { primary: '#E4AA48', secondary: '#1E1E1E', accent: '#E4AA48' } as const

const TAGLINE = 'Chixn is what we do.'
const STORY = [
  'Paradise Chixn keeps it simple on purpose. Every bowl starts with boneless thigh, marinated in citrus-garlic mojo and fire-grilled to order. From there you pick a style and a size, and we build it over cilantro-lime or Rojo rice, pinto or black beans, fresh toppings, a signature sauce, and a yogurt drizzle.',
  'All six styles are on the menu: Mojo, Green Chile Lemon Pepper, BBQ, Jerk, Southern Creole and Chicken & Andouille Jambalaya. Creole and jambalaya run as weekend specials. Three yogurt sauces (Smoked Pecan, Toasted Pepita Green Chile and Benne Seed Creole) never overlap the cooked sauces. Swap any sauce or yogurt at no charge.',
  'Big flavor, fair prices and a bowl worth finding the truck for.',
]

export function buildDoc(assetIdFor: (photoId: string) => string) {
  const kit = BUILDER_KITS['food-truck']!
  const img = (id: string, alt: string): ImageRef => ({ assetId: assetIdFor(id), alt })
  const content: SiteDocContent = structuredClone(kit.template({ name: 'Paradise Chixn' }))
  content.business.tagline = TAGLINE
  content.seo = {
    siteTitle: 'Paradise Chixn',
    description: 'Paradise Chixn: fire-grilled chicken bowls in six styles, a yogurt drizzle on every bowl, Creole Street Corn and cold cup drinks.',
  }

  const page = (id: string) => content.pages.find((p) => p.id === id)!
  const sec = <T extends Section['type']>(pageId: string, sectionId: string, type: T) => {
    const s = page(pageId).sections.find((x) => x.id === sectionId)
    if (!s || s.type !== type) throw new Error(`kit section ${pageId}/${sectionId} (${type}) not found`)
    return s as Extract<Section, { type: T }>
  }

  // ---- Home
  const hero = sec('home', 'hero', 'hero')
  Object.assign(hero.props, {
    eyebrow: 'Food truck',
    headline: 'Chixn is *what we do.*',
    subhead: 'Fire-grilled chicken bowls in six styles, with a yogurt drizzle on every bowl. Regular $10 · Big $13.',
    image: img('lineup', SECTION_ALT.lineup),
    primaryCta: { label: 'See the menu', target: { kind: 'page', pageId: 'menu' } },
    secondaryCta: { label: 'Find the truck', target: { kind: 'section', pageId: 'home', sectionId: 'today' } },
  })
  const today = sec('home', 'today', 'today')
  today.props = { heading: 'Find the truck', emptyBehavior: 'show-text', emptyText: 'Our schedule and spots are being set now. Check back for where we’ll be parked.' }
  const ticker = sec('home', 'ticker', 'ticker')
  ticker.props = { label: 'Six styles', items: ['Mojo', 'Green Chile Lemon Pepper', 'BBQ', 'Jerk', 'Southern Creole', 'Chicken & Andouille Jambalaya'] }
  const features = sec('home', 'features', 'feature_rows')
  features.props = {
    heading: 'One bowl. *Six styles.*',
    items: [
      { label: 'Bowls', title: 'Fire-grilled to order', body: 'Boneless thigh, marinated in citrus-garlic mojo, over cilantro-lime or Rojo rice with pinto or black beans and fresh toppings. Regular $10, Big $13.', image: img('chixn-bowl', SECTION_ALT['chixn-bowl']) },
      { label: 'Sauces', title: 'Sauce is the move', body: 'Four signature sauces (Texas Tea, Green Chile Lemon Pepper, Blueberry BBQ, Jerk Honey Butter) and three yogurt sauces. Every bowl gets one of each. Default yogurt is Smoked Pecan.', image: img('sauces', SECTION_ALT.sauces) },
      { label: 'Side', title: 'Creole Street Corn', body: 'Corn lives on the side, not in the bowl. Charred corn, Creole butter, pecan yogurt, cotija and lime. $6.', image: img('creole-street-corn', ITEM_ALT['creole-street-corn']) },
      { label: 'Drinks', title: 'Cold cups', body: 'House Sweet Tea, House Lemonade, Blueberry Lemonade and Jamaica, $4 each in 16 oz cups. Canned and jarred house drinks are coming soon.', image: img('drinks', SECTION_ALT.drinks) },
    ],
  }
  const orderCta = sec('home', 'menu-cta', 'cta_band')
  orderCta.props = {
    headline: 'Order ahead is coming soon',
    body: 'Online ordering for pickup and delivery is on the way. For now, order at the window.',
    cta: { label: 'See the menu', target: { kind: 'page', pageId: 'menu' } },
    image: img('regular-combo', ITEM_ALT['regular-combo']),
  }

  // ---- Menu (every item, size, choice group and label comes from menu.ts)
  const menu = sec('menu', 'menu', 'menu')
  menu.props = {
    heading: 'The Menu',
    intro: 'One bowl. Six styles. A yogurt drizzle on every bowl.',
    categories: MENU.map((c) => ({
      name: c.name,
      ...(c.note ? { note: c.note } : {}),
      ...(c.choices ? { choices: c.choices } : {}),
      items: c.items.map((i) => ({
        name: i.name,
        ...(i.description ? { description: i.description } : {}),
        ...(i.price ? { price: i.price } : {}),
        ...(i.prices ? { prices: i.prices } : {}),
        ...(i.availability ? { availability: i.availability } : {}),
        ...(i.comingSoon ? { comingSoon: true } : {}),
        ...(i.noPhoto ? {} : { image: img(i.id, ITEM_ALT[i.id]) }),
      })),
    })),
    note: PRICE_NOTE,
  }
  const menuCta = sec('menu', 'catering-cta', 'cta_band')
  menuCta.props = {
    headline: 'Order ahead is coming soon',
    body: 'Online ordering for pickup and delivery is on the way. Feeding a crowd? The family pack feeds about 4, and catering booking opens soon.',
    cta: { label: 'Catering', target: { kind: 'page', pageId: 'catering' } },
  }

  // ---- About
  const story = sec('about', 'story', 'about')
  story.props = { heading: 'Chixn is *what we do.*', body: paragraphs(...STORY), image: img('chixn-bowl', SECTION_ALT['chixn-bowl']) }
  const faq = sec('about', 'faq', 'faq')
  faq.props = {
    heading: 'Good to know',
    items: [
      { q: 'How do I find the truck?', a: paragraphs('Our weekly schedule and spots are being set now. Check the home page; it will list where we’ll be parked.') },
      { q: 'Are Southern Creole and jambalaya always on?', a: paragraphs('They stay on the menu and run as weekend specials, so the weekday line stays fast.') },
      { q: 'Can I swap sauces?', a: paragraphs('Yes. Any signature sauce or yogurt sauce swaps at no charge.') },
      { q: 'Is online ordering open?', a: paragraphs('Not yet. Order ahead for pickup and delivery is coming soon.') },
    ],
  }

  // ---- Catering (booking opens later: the form stays in the file, hidden)
  const cHero = sec('catering', 'catering-hero', 'hero')
  cHero.props = {
    eyebrow: 'Catering and events',
    headline: 'Bowls for the *crowd*',
    subhead: 'The full bowl menu, cooked on site. Booking opens soon.',
    image: img('family-pack', ITEM_ALT['family-pack']),
    primaryCta: { label: 'See the menu', target: { kind: 'page', pageId: 'menu' } },
  }
  const packages = sec('catering', 'packages', 'services')
  packages.props = {
    heading: 'Ways we can help',
    items: [
      { title: 'Truck at your event', body: 'The full bowl menu, cooked on site.', icon: 'truck' },
      { title: 'Family pack', body: 'Feeds about 4. Yogurt and sides are add-ons.', price: '$40', icon: 'utensils' },
      { title: 'Custom menu', body: 'Pick the styles your guests will love.', icon: 'star' },
    ],
  }
  const cFaq = sec('catering', 'catering-faq', 'faq')
  cFaq.props = {
    heading: 'Catering questions',
    items: [
      { q: 'Is catering booking open?', a: paragraphs('Not yet. Booking opens soon; check back here.') },
      { q: 'What can you serve?', a: paragraphs('The full bowl menu: six styles, a yogurt drizzle on every bowl, Creole Street Corn and cold cups.') },
      { q: 'What do you need from us on the day?', a: paragraphs('A level spot for the truck near your guests and a clear way in and out. We’ll go over the details with you before the event.') },
    ],
  }
  // The kit's "How catering works" steps promise replies to a request; there is no request form yet.
  sec('catering', 'catering-steps', 'services').hidden = true
  const cForm = sec('catering', 'catering-form', 'catering_request')
  void cForm

  // ---- Contact (details arrive later; the form and hours stay in the file and show once real)
  const contact = page('contact')
  contact.sections.splice(1, 0, {
    id: 'find-soon', type: 'cta_band', variant: 'outline', hidden: false,
    props: {
      headline: 'Find the truck',
      body: 'Our schedule and spots are being set now. Contact details and online ordering are coming soon.',
      cta: { label: 'See the menu', target: { kind: 'page', pageId: 'menu' } },
    },
  })

  // Booking is not open yet, so the header button says what the page is, not "Book".
  for (const p of content.pages) for (const s of p.sections) if (s.type === 'header') s.props.ctaLabel = 'Catering'

  const brand = brandFor(kit, { colors: { ...BRAND } }, 'owner')
  brand.logo = { assetId: assetIdFor('logo'), alt: 'Paradise Chixn' }
  const doc = assembleDoc(kit, content, brand)
  // The contact form and catering form stay hidden until there is a real inbox to send them to.
  for (const p of doc.pages) for (const s of p.sections) if (s.type === 'contact_form' || s.type === 'catering_request') s.hidden = true
  doc.integrations = { bookingEnabled: false, formsEnabled: false }
  // Signature: dark ground, signature fonts (food truck on the Signature look, Clarence 2026-12-07).
  doc.style = { ...lookFor('restaurant'), motion: 'full' }
  return doc
}

export const tenant: TenantDefinition = {
  slug: SLUG,
  photosDir: join(HERE, 'photos'),
  photos: PHOTOS,
  doc: buildDoc,
}
