// Language helpers for yakini.digital.
// English stays at existing URLs. Spanish lives under /es, except the academy
// class which already has language-specific paths (/class and /clase).
// A visitor's choice is remembered in a cookie, but a pasted URL is never
// force-redirected to the other language.

export type Locale = 'en' | 'es'

export const LOCALES: readonly Locale[] = ['en', 'es']
export const DEFAULT_LOCALE: Locale = 'en'
export const LOCALE_COOKIE = 'yakini_lang'
export const LOCALE_HEADER = 'x-yakini-locale'

/** Paths that already encode language and must not gain an /es prefix. */
export const ACADEMY_PATHS = {
  landing: { en: '/class', es: '/clase' },
  watch: { en: '/class/watch', es: '/clase/ver' },
  unsubscribe: { en: '/class/unsubscribe', es: '/clase/baja' },
  privacy: { en: '/privacy', es: '/es/privacy' },
} as const

const ACADEMY_EN = [/^\/class\/?$/, /^\/class\/watch\/?$/, /^\/class\/unsubscribe\/?$/]
const ACADEMY_ES = [/^\/clase\/?$/, /^\/clase\/ver\/?$/, /^\/clase\/baja\/?$/]

export function splitPath(href: string): { path: string; query: string; hash: string } {
  const [withoutHash, hash = ''] = href.split('#')
  const [path, query = ''] = withoutHash.split('?')
  return { path: path || '/', query, hash }
}

export function joinPath(path: string, query = '', hash = ''): string {
  return `${path}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`
}

export function stripLocale(pathname: string): string {
  const p = pathname || '/'
  if (p === '/es' || p === '/es/') return '/'
  if (p.startsWith('/es/')) {
    const rest = p.slice(3)
    return rest.startsWith('/') ? rest : `/${rest}`
  }
  return p
}

export function localeFromPath(pathname: string): Locale {
  const p = pathname || '/'
  if (p === '/es' || p.startsWith('/es/')) return 'es'
  if (ACADEMY_ES.some((re) => re.test(p))) return 'es'
  return 'en'
}

export function localeFromSearch(search: string | URLSearchParams | null | undefined): Locale | null {
  if (!search) return null
  const params = typeof search === 'string' ? new URLSearchParams(search.startsWith('?') ? search.slice(1) : search) : search
  const lang = params.get('lang')
  return lang === 'es' || lang === 'en' ? lang : null
}

/**
 * Paths with a finished Spanish version in this first pass: home, pricing,
 * and the legal pages linked from sign-up. Other marketing URLs stay English
 * until Clarence asks for the rest of the site.
 */
export const SPANISH_READY = new Set(['/', '/pricing', '/terms', '/privacy'])
/** Book-a-call and contact have no Spanish page yet; stay off the English forms. */
export const SPANISH_CALL_MAILTO =
  'mailto:clarence@yakini.digital?subject=' + encodeURIComponent('Quiero agendar una llamada')
export const PORTAL_SPANISH_READY = new Set([
  '/start',
  '/start/welcome',
  '/start/status',
  '/enter',
  '/enter/confirm',
  '/enter/demo',
  '/terms',
  '/privacy',
  '/billing/return',
])

export function isSpanishReadyPath(pathname: string, kind: 'site' | 'portal' = 'site'): boolean {
  const bare = stripLocale(splitPath(pathname).path)
  const ready = kind === 'portal' ? PORTAL_SPANISH_READY : SPANISH_READY
  if (ready.has(bare)) return true
  if (bare.startsWith('/start/')) return PORTAL_SPANISH_READY.has(bare) || kind === 'portal' && bare.startsWith('/start/')
  return false
}

/** Map a path (any locale) onto the URL that should be used for `locale`. */
export function localizePath(href: string, locale: Locale): string {
  if (!href || href.startsWith('tel:') || href.startsWith('mailto:') || href.startsWith('sms:')) return href
  if (href.startsWith('http://') || href.startsWith('https://')) return localizeAbsolute(href, locale)

  const { path, query, hash } = splitPath(href)
  const bare = stripLocale(path)

  if (bare === '/class' || bare === '/class/') return joinPath(ACADEMY_PATHS.landing[locale], query, hash)
  if (bare === '/class/watch' || bare === '/clase/ver') return joinPath(ACADEMY_PATHS.watch[locale], query, hash)
  if (bare === '/class/unsubscribe' || bare === '/clase/baja') return joinPath(ACADEMY_PATHS.unsubscribe[locale], query, hash)
  if (bare === '/clase' || bare === '/clase/') return joinPath(ACADEMY_PATHS.landing[locale], query, hash)

  // /privacy?lang=es is kept working; the Spanish canonical is /es/privacy.
  if (bare === '/privacy') {
    const params = new URLSearchParams(query)
    params.delete('lang')
    const q = params.toString()
    return joinPath(ACADEMY_PATHS.privacy[locale], q, hash)
  }

  if (locale === 'en') return joinPath(bare, query, hash)
  // Unfinished Spanish pages must not send a visitor to English. Book-a-call
  // and contact go to a mailto; everything else falls back to the Spanish home.
  // /es/demo is a standalone walkthrough URL, not the Spanish /demo kit builder.
  if (!isSpanishReadyPath(bare, 'site') && !isSpanishReadyPath(bare, 'portal')) {
    if (bare === '/apply' || bare === '/contact') return SPANISH_CALL_MAILTO
    return joinPath('/es', query, hash)
  }
  if (bare === '/') return joinPath('/es', query, hash)
  return joinPath(`/es${bare}`, query, hash)
}

export function portalOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_PORTAL_ORIGIN || process.env.PORTAL_ORIGIN || 'https://portal.yakini.digital'
  return raw.replace(/\/$/, '')
}

export function localizeAbsolute(url: string, locale: Locale): string {
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase()
    const ours =
      host === 'yakini.digital' ||
      host === 'www.yakini.digital' ||
      host === 'portal.yakini.digital'
    if (!ours) return url
    const next = localizePath(`${u.pathname}${u.search}${u.hash}`, locale)
    if (next.startsWith('mailto:') || next.startsWith('tel:') || next.startsWith('sms:')) return next
    const parts = splitPath(next)
    u.pathname = parts.path
    u.search = parts.query ? `?${parts.query}` : ''
    u.hash = parts.hash ? `#${parts.hash}` : ''
    if (host === 'portal.yakini.digital') {
      const portal = new URL(portalOrigin())
      u.protocol = portal.protocol
      u.host = portal.host
    }
    return u.toString()
  } catch {
    return url
  }
}

export function alternatesFor(pathname: string, origin = 'https://yakini.digital'): {
  canonical: string
  languages: Record<string, string>
} {
  const bare = stripLocale(pathname)
  const en = `${origin}${localizePath(bare, 'en')}`
  const es = `${origin}${localizePath(bare, 'es')}`
  const locale = localeFromPath(pathname)
  return {
    canonical: locale === 'es' ? es : en,
    languages: { en, es, 'x-default': en },
  }
}

/** Set on an explicit ES/EN click only — never as a side-effect of visiting a URL. */
export function setLocaleCookie(locale: Locale, hostname?: string): void {
  if (typeof document === 'undefined') return
  const host = hostname ?? window.location.hostname
  const onSite = host === 'yakini.digital' || host.endsWith('.yakini.digital')
  const domain = onSite ? '; Domain=.yakini.digital' : ''
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${domain}`
}

export function readLocaleCookie(cookieHeader: string | undefined | null): Locale | null {
  if (!cookieHeader) return null
  const m = cookieHeader.match(/(?:^|;\s*)yakini_lang=(en|es)(?:;|$)/)
  return m ? (m[1] as Locale) : null
}

/** Browser language may *suggest* Spanish; it must never force a redirect. */
export function browserSuggestsSpanish(acceptLanguage: string | null | undefined): boolean {
  if (!acceptLanguage) return false
  const first = acceptLanguage.split(',')[0]?.trim().toLowerCase() ?? ''
  return first === 'es' || first.startsWith('es-')
}

export function isPublicMarketingPath(pathname: string): boolean {
  const bare = stripLocale(pathname)
  if (bare.startsWith('/api/')) return false
  if (bare.startsWith('/dashboard')) return false
  if (bare.startsWith('/sign')) return false
  if (bare.startsWith('/sentry-test')) return false
  if (bare.startsWith('/_next')) return false
  return true
}
