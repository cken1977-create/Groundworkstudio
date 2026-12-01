/**
 * Studio Content-Security-Policy. A fresh nonce is minted per request in proxy.ts
 * so Next.js can attach it to its own scripts, which lets us drop script-src
 * 'unsafe-inline'. style-src uses the same nonce for <style> tags; React style
 * attributes (the editor tour highlight) are allowed via style-src-attr only.
 * Client-site responses get a stricter CSP from the renderer in Phase 3.
 */
export type StudioCspOptions = {
  isDev?: boolean
  posthogHost?: string
}

const NONCE_RE = /^[A-Za-z0-9+/_=-]+$/

export function buildStudioCsp(nonce: string, opts: StudioCspOptions = {}): string {
  if (!NONCE_RE.test(nonce)) throw new Error('invalid csp nonce')
  const posthogHost = (opts.posthogHost || '').trim()
  const connect = ["'self'", 'https://*.ingest.sentry.io', 'https://*.ingest.us.sentry.io', posthogHost].filter(Boolean).join(' ')
  const script = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", opts.isDev ? "'unsafe-eval'" : ''].filter(Boolean).join(' ')
  return [
    "default-src 'self'",
    `script-src ${script}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    // blob: audio: Destiny's spoken Help answers, fetched from the studio and played from memory.
    "media-src 'self' blob:",
    // data: fonts: a site's headline font sent inside its own page (the studio previews them too).
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    // Continue to PayPal is a form post whose answer sends the owner on to PayPal's approval page.
    // Browsers check form-action on that redirect too, so PayPal's two approval hosts are allowed.
    "form-action 'self' https://www.paypal.com https://www.sandbox.paypal.com",
    "object-src 'none'",
  ].join('; ')
}

/**
 * Client-site CSP (spec 13.5): nothing loads from outside the site. Same nonce scheme as the
 * studio so the page's own scripts run, but no analytics or error-reporting hosts, and style
 * attributes are allowed only for the brand color variables on the site wrapper.
 */
export function buildSiteCsp(nonce: string, opts: { isDev?: boolean } = {}): string {
  if (!NONCE_RE.test(nonce)) throw new Error('invalid csp nonce')
  const script = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", opts.isDev ? "'unsafe-eval'" : ''].filter(Boolean).join(' ')
  return [
    "default-src 'self'",
    `script-src ${script}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    // data: fonts: the site's own headline font, cut to its characters, sent inside the page.
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
}

/**
 * Permissions-Policy. The studio may use the microphone on its own pages only (the Chat and Help
 * tabs' "speak your request" buttons, spec 10.4). Client sites never get it, nor the camera or
 * location.
 */
export const SITE_PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=()'
export const STUDIO_PERMISSIONS_POLICY = 'camera=(), microphone=(self), geolocation=()'
