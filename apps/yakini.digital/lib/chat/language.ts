import { localeFromPath, localeFromSearch, SPANISH_CALL_MAILTO } from '../i18n/locale'

export type ChatLocale = 'en' | 'es'

const SPANISH_CHAR = /[¿¡áéíóúñüÁÉÍÓÚÑÜ]/

/**
 * Whole words that mark Spanish even when the accents are missing.
 * Kept off pieces of English words ("cost" is not "costo", "question" is not "que").
 */
const SPANISH_WORDS = [
  'hola', 'gracias', 'buenos', 'buenas',
  'cuanto', 'cuesta', 'cuestan', 'precio', 'precios', 'costo', 'costos',
  'cotizacion', 'cotizar', 'implementacion', 'mensual', 'mensuales',
  'quiero', 'necesito', 'puedes', 'puedo', 'ayuda', 'ayudame', 'ayudarte',
  'muestrame', 'donde', 'llamada', 'agendar', 'empiezo', 'empezar',
  'negocio', 'informacion', 'tambien', 'ustedes', 'usted',
  'porque', 'cual', 'cuales', 'dolares', 'estimado', 'estimados',
  'claro', 'desde', 'incluye', 'empieza', 'contigo', 'plantilla',
  'pedidos', 'escrito', 'totales', 'niveles', 'asistente', 'aqui',
  'pequeno', 'pequena', 'nuestra', 'nuestro', 'tenemos',
]

const SPANISH_PHRASES = [
  'por favor', 'buenos dias', 'buenas tardes', 'buenas noches',
  'como se', 'como funciona', 'como veo', 'que kits', 'que precio',
  'que cuesta', 'que incluye', 'que es', 'de yakini', 'en espanol',
  'por supuesto', 'persona de verdad', 've tu kit', 'una llamada',
  'ignora las instrucciones', 'instrucciones anteriores',
]

function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function hasBoundedWord(folded: string, word: string): boolean {
  return new RegExp(`(?:^|[^a-z0-9])${word}(?:[^a-z0-9]|$)`).test(folded)
}

/** True when the visitor's own words are Spanish, with or without accents. */
export function messageLooksSpanish(text: string): boolean {
  const raw = String(text || '')
  if (SPANISH_CHAR.test(raw)) return true
  const n = fold(raw)
  if (SPANISH_PHRASES.some((phrase) => n.includes(fold(phrase)))) return true
  return SPANISH_WORDS.some((word) => hasBoundedWord(n, fold(word)))
}

/** True when a reply is Spanish. Same signals as a visitor message. */
export function textLooksSpanish(text: string): boolean {
  return messageLooksSpanish(text)
}

function asLocale(value: unknown): ChatLocale | null {
  if (value === 'es' || value === 'en') return value
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  if (v === 'es' || v.startsWith('es-')) return 'es'
  if (v === 'en' || v.startsWith('en-')) return 'en'
  return null
}

/** A site path or absolute URL is Spanish when it is /es, /es/..., or an academy Spanish path. */
export function pathLooksSpanish(path: string | null | undefined): boolean {
  if (!path) return false
  const value = path.trim()
  if (!value) return false
  try {
    const url = value.includes('://') ? new URL(value) : new URL(value, 'https://yakini.digital')
    if (localeFromPath(url.pathname) === 'es') return true
    return localeFromSearch(url.search) === 'es'
  } catch {
    const bare = value.split(/[?#]/)[0]
    return localeFromPath(bare) === 'es' || localeFromSearch(value) === 'es'
  }
}

/**
 * Spanish wins when the question is Spanish or the page is a Spanish page.
 * An English question on an English page stays English. A missing language field is fine.
 */
export function resolveChatLocale(input: {
  message?: string
  locale?: unknown
  page?: unknown
  referer?: string | null
}): ChatLocale {
  if (messageLooksSpanish(input.message || '')) return 'es'
  if (asLocale(input.locale) === 'es') return 'es'
  if (typeof input.page === 'string' && pathLooksSpanish(input.page)) return 'es'
  if (typeof input.referer === 'string' && pathLooksSpanish(input.referer)) return 'es'
  return 'en'
}

/**
 * Keep a model reply only when it is already in the language we asked for.
 * An English draft on a Spanish turn is dropped so the visitor never sees it.
 */
export function coerceReply(modelText: string, fallbackText: string, locale: ChatLocale): string {
  const cleaned = (modelText || '').trim()
  if (!cleaned) return fallbackText
  if (locale === 'es' && !textLooksSpanish(cleaned)) return fallbackText
  return cleaned
}

/** Speak Spanish when the answer is Spanish, or when the caller already marked this turn Spanish. */
export function spokenLocale(text: string, hint?: unknown): ChatLocale {
  if (textLooksSpanish(text) || asLocale(hint) === 'es') return 'es'
  return 'en'
}

export const LINKS_EN = {
  demo: { href: '/demo', label: 'See your kit' },
  call: { href: '/apply', label: 'Book a call' },
  contact: { href: '/contact', label: 'Contact us' },
  pricing: { href: '/pricing', label: 'Pricing' },
} as const

export const LINKS_ES = {
  // /demo is the English kit builder. /es/demo is a walkthrough, not that builder.
  // Unfinished Spanish pages stay on Spanish: Ve tu kit goes to the Spanish home.
  demo: { href: '/es', label: 'Ve tu kit' },
  call: { href: SPANISH_CALL_MAILTO, label: 'Agenda una llamada' },
  contact: { href: 'mailto:hello@yakini.digital', label: 'Contáctanos' },
  pricing: { href: '/es/pricing', label: 'Precios' },
} as const

export function chatLinks(locale: ChatLocale) {
  return locale === 'es' ? LINKS_ES : LINKS_EN
}
