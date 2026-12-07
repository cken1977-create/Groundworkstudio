import type { BrandConfig } from '@yakini/config'
import { BOWL_BASE, BOWL_STYLES, COMBOS, DRINKS, EXTRAS, PRICE_NOTE, SAUCE_SWAP_NOTE, SIZES, TOSS, usd } from './menu'
import { SITE_URL } from './site'

const sizePrice = SIZES.map(s => usd(s.price)).join(' / ')

/**
 * Paradise Chixn — fire-grilled chicken bowl food truck.
 * Palette and logo come from the halo-X brand set.
 */
export const config: BrandConfig = {
  business: {
    name: 'Paradise Chixn',
    tagline: 'Chixn is what we do.',
    description:
      'Paradise Chixn is a food truck serving fire-grilled chicken bowls in four styles: Green Chile Lemon Pepper, Jerk, BBQ and Southern Creole. Mojo-marinated thigh over rice and beans with house sauces and fresh cup drinks.',
  },

  brand: {
    designSystem: 'editorial',
    colors: {
      primary: '#E4AA48', // gold
      accent: '#B8862E', // deep gold (use on cream)
      background: '#1E1E1E', // charcoal
      text: '#FAEBD8', // cream
      textMuted: '#C9BBA6',
      border: 'rgba(250,235,216,0.16)',
    },
    fonts: {
      display: 'Oswald',
      body: 'Work Sans',
    },
    logo: {
      dark: '/brand/logo-dark-bg.svg',
      light: '/brand/logo-light-bg.svg',
      text: 'Paradise Chixn',
    },
    favicon: '/icon.svg',
  },

  contact: {
    // Required by the shared config schema. Not shown anywhere on the site;
    // replace with the real inbox once one exists.
    email: 'TBD',
    location: 'Location coming soon',
    hours: 'Schedule coming soon',
  },

  social: [],

  services: {
    headline: 'Catering',
    subheadline: 'Bowls for the crowd. Booking opens soon.',
    items: [
      {
        title: 'Truck at your event',
        description: 'The full bowl menu, cooked on site.',
        icon: '🔥',
      },
    ],
  },

  menu: {
    headline: 'The Menu',
    subheadline: 'One bowl. Four styles. Two sizes.',
    paymentNote: PRICE_NOTE,
    categories: [
      {
        name: 'Chixn Bowls',
        note: `${BOWL_BASE} ${SAUCE_SWAP_NOTE}`,
        items: BOWL_STYLES.map(s => ({
          name: s.name,
          description: `${s.blurb} Sauce: ${s.sauce}.`,
          price: sizePrice,
        })),
      },
      {
        name: 'Chixn Toss',
        items: [{ name: TOSS.name, description: TOSS.detail, price: usd(TOSS.price) }],
      },
      {
        name: 'Extras',
        items: EXTRAS.map(e => ({ name: e.name, description: e.detail, price: usd(e.price) })),
      },
      {
        name: 'Drinks',
        items: DRINKS.map(d => ({ name: d.name, description: d.detail, price: usd(d.price) })),
      },
      {
        name: 'Combos',
        items: COMBOS.map(c => ({ name: c.name, description: c.detail, price: usd(c.price) })),
      },
    ],
  },

  about: {
    headline: 'Chixn is what we do.',
    subheadline: 'One truck. One bird. Done right.',
    story:
      'Paradise Chixn keeps it simple on purpose. Every bowl starts with boneless thigh, marinated in citrus-garlic mojo and fire-grilled to order. From there you pick a style and a size, and we build it over rice and beans with fresh, bright toppings.\n\nFour styles, four house sauces: Green Chile Lemon Pepper, Jerk Honey Butter, Blueberry BBQ and Texas Tea. Swap any sauce onto any style. No upcharge, no fuss.',
    mission: 'Big flavor, fair prices and a bowl worth finding the truck for.',
  },

  portfolio: {
    headline: 'Bowls',
    subheadline: 'The lineup.',
    items: [],
  },

  home: {
    hero: {
      headline: 'Chixn is what we do.',
      subheadline: 'Fire-grilled chicken bowls in four styles, with house sauces and fresh cup drinks.',
      cta: 'See the menu',
      ctaLink: '/menu',
    },
  },

  contactPage: {
    headline: 'Find the truck',
    subheadline: 'Schedule coming soon.',
    formIntro: 'Catering booking opens soon.',
  },

  portal: {
    enabled: false,
    welcomeMessage: 'Welcome back.',
  },

  seo: {
    // Placeholder until a domain is chosen (see config/site.ts SITE_URL).
    siteUrl: SITE_URL || 'http://localhost:3000',
    keywords: ['paradise chixn', 'chicken bowl food truck', 'jerk chicken bowl', 'green chile lemon pepper chicken', 'food truck'],
    ogImage: '/og.jpg',
  },

  yakini: {
    clientId: 'paradise-chixn',
    tier: 'starter',
    showCredit: true,
  },
}
