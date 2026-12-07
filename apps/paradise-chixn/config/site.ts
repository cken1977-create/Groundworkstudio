/**
 * Site-level settings for Paradise Chixn that sit outside BrandConfig.
 *
 * Rule: anything not confirmed by the owner stays EMPTY and the site shows
 * "coming soon" instead. Never fill these with a guess — no invented
 * addresses, hours, phone numbers or emails.
 */

const env = (v: string | undefined) => (v ?? '').trim()
const isHttps = (u: string) => /^https:\/\//i.test(u)

/**
 * Online ordering links. All empty until the accounts exist.
 *  - NEXT_PUBLIC_ORDER_PICKUP_URL   order ahead for pickup at the truck
 *  - NEXT_PUBLIC_ORDER_GOOGLE_URL   order from the Google listing
 *  - NEXT_PUBLIC_ORDER_DELIVERY_URL delivery on set nights
 * While empty, every order button points at ORDER_PLACEHOLDER.
 */
export const ORDER_PICKUP_URL = env(process.env.NEXT_PUBLIC_ORDER_PICKUP_URL)
export const ORDER_GOOGLE_URL = env(process.env.NEXT_PUBLIC_ORDER_GOOGLE_URL)
export const ORDER_DELIVERY_URL = env(process.env.NEXT_PUBLIC_ORDER_DELIVERY_URL)

/** Where order buttons go until a real ordering link is set. */
export const ORDER_PLACEHOLDER = '/order#coming-soon'

export type OrderChannel = {
  id: 'pickup' | 'google' | 'delivery'
  label: string
  detail: string
  url: string
  live: boolean
}

export const ORDER_CHANNELS: OrderChannel[] = [
  { id: 'pickup', label: 'Order ahead for pickup', detail: 'Skip the line and grab it at the window.', url: ORDER_PICKUP_URL },
  { id: 'google', label: 'Order from our Google listing', detail: 'Order straight from search and maps.', url: ORDER_GOOGLE_URL },
  { id: 'delivery', label: 'Delivery', detail: 'Bowls to your door on set nights.', url: ORDER_DELIVERY_URL },
].map(c => ({ ...c, live: isHttps(c.url), url: isHttps(c.url) ? c.url : ORDER_PLACEHOLDER })) as OrderChannel[]

/** The main "Order" button: first live channel, else the placeholder. */
export const PRIMARY_ORDER_URL = ORDER_CHANNELS.find(c => c.live)?.url ?? ORDER_PLACEHOLDER
export const HAS_ONLINE_ORDERING = ORDER_CHANNELS.some(c => c.live)

/**
 * Truck schedule. EMPTY until the owner confirms spots and hours.
 * Each stop needs all three fields from the owner — do not guess.
 */
export type TruckStop = { day: string; place: string; hours: string }
export const TRUCK_SCHEDULE: TruckStop[] = []

/** Contact + social. Hidden while empty. */
export const PHONE_DISPLAY: string = ''
export const PHONE_TEL: string = ''
export const PUBLIC_EMAIL: string = ''
export const INSTAGRAM_URL: string = ''
export const FACEBOOK_URL: string = ''

/**
 * Public site URL. Unset until a domain is chosen. While unset the site
 * asks search engines NOT to index it (preview / pre-launch only).
 */
export const SITE_URL = env(process.env.NEXT_PUBLIC_SITE_URL)
export const ALLOW_INDEXING = isHttps(SITE_URL)

/** Canonical tag only once a real domain is set; pre-launch hosts get none. */
export const canonical = (path: string) => (ALLOW_INDEXING ? { canonical: path } : undefined)
