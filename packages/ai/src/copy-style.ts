/**
 * Design D6: copy with a voice. The writing rules the generate prompt asks for, checked in code so
 * they hold whatever the model writes (and for the kits' own starter copy):
 * - the Home hero headline is 3 to 8 words, at most one *accent phrase*, never the business name alone;
 * - no stock filler anywhere ("Welcome to", "Hungry yet?", ...);
 * - every call-to-action link starts with a verb and says where it goes ("See tonight's menu").
 * Pure functions on plain strings: no model, no network.
 */

/** Stock filler that says nothing about the business (matched case-insensitively, apostrophes either way). */
export const BANNED_FILLER = [
  'hungry yet', 'what people say', 'welcome to', 'we are passionate', 'we’re passionate', "we're passionate",
  'quality you can trust', 'look no further', 'one-stop shop', 'one stop shop',
] as const

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()

/** The banned filler phrases a text contains. */
export function fillerIn(text: string): string[] {
  const t = norm(text)
  return [...new Set(BANNED_FILLER.map(norm).filter((p) => t.includes(p)))]
}

const plain = (s: string) => s.replace(/\*/g, '').replace(/ /g, ' ').trim()
const words = (s: string) => plain(s).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w))

export const HEADLINE_WORDS = { min: 3, max: 8 } as const

/** Problems with a Home hero headline (empty when it follows the rules). */
export function headlineIssues(headline: string, businessName: string): string[] {
  const out: string[] = []
  const n = words(headline).length
  if (n < HEADLINE_WORDS.min || n > HEADLINE_WORDS.max) out.push(`The Home headline must be ${HEADLINE_WORDS.min} to ${HEADLINE_WORDS.max} words (it has ${n}).`)
  if ((headline.match(/\*/g) ?? []).length > 2) out.push('The Home headline can mark at most one *accent phrase*.')
  const bare = (s: string) => norm(plain(s)).replace(/[^\p{L}\p{N} ]/gu, '').trim()
  if (businessName.trim() && bare(headline) === bare(businessName)) out.push('The Home headline must say something about the business, not just its name.')
  return out
}

/** Verbs a call-to-action may start with. */
export const CTA_VERBS = new Set([
  'see', 'view', 'book', 'call', 'order', 'get', 'plan', 'request', 'ask', 'visit', 'find', 'start', 'schedule',
  'reserve', 'apply', 'enroll', 'join', 'volunteer', 'donate', 'browse', 'explore', 'meet', 'read', 'send', 'tell',
  'talk', 'contact', 'email', 'text', 'message', 'follow', 'shop', 'check', 'learn', 'download', 'claim', 'sign',
  'drive', 'hire', 'list', 'sell', 'buy', 'rent', 'tour', 'take', 'grab', 'pick', 'come', 'stop', 'try', 'give',
  'bring', 'set', 'chat', 'catch', 'track', 'compare', 'discover', 'share', 'register', 'subscribe', 'report', 'make',
])

/** Problems with a call-to-action label: it must start with a verb and name where it goes (two words or more). */
export function ctaIssues(label: string): string[] {
  const w = words(label).map((x) => x.toLowerCase().replace(/[^\p{L}]/gu, ''))
  if (!w.length) return ['A button needs a label.']
  const out: string[] = []
  if (!CTA_VERBS.has(w[0])) out.push(`Start the button “${label}” with a verb, like “See”, “Book” or “Call”.`)
  if (w.length < 2) out.push(`Say where the button “${label}” goes, like “Book a table”.`)
  return out
}

export type StyleIssue = { kind: 'headline' | 'filler' | 'cta'; path: (string | number)[]; text: string; message: string }

type Json = unknown
const isCta = (v: Json): v is { label: string; target: unknown } =>
  !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { label?: unknown }).label === 'string' && 'target' in (v as object)

/**
 * Every style problem in site content: the Home hero headline, filler anywhere, and every
 * call-to-action link (objects with a label and a target). Paths point at the offending value.
 */
export function styleIssues(content: { business: { name: string }; pages: { slug: string; sections: { type: string; props: unknown }[] }[]; nav?: unknown; footer?: unknown }): StyleIssue[] {
  const out: StyleIssue[] = []
  const name = content.business.name
  const walk = (v: Json, path: (string | number)[]) => {
    if (typeof v === 'string') {
      for (const f of fillerIn(v)) out.push({ kind: 'filler', path, text: v, message: `Replace the stock phrase “${f}” with something specific to this business.` })
      return
    }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, [...path, i])); return }
    if (!v || typeof v !== 'object') return
    if (isCta(v)) for (const m of ctaIssues(v.label)) out.push({ kind: 'cta', path: [...path, 'label'], text: v.label, message: m })
    for (const [k, x] of Object.entries(v)) walk(x, [...path, k])
  }
  content.pages.forEach((p, pi) => p.sections.forEach((s, si) => {
    const props = s.props as { headline?: unknown }
    if (p.slug === '' && s.type === 'hero' && typeof props.headline === 'string') {
      for (const m of headlineIssues(props.headline, name)) out.push({ kind: 'headline', path: ['pages', pi, 'sections', si, 'props', 'headline'], text: props.headline, message: m })
    }
    walk(s.props, ['pages', pi, 'sections', si, 'props'])
  }))
  if (content.nav) walk(content.nav, ['nav'])
  if (content.footer) walk(content.footer, ['footer'])
  return out
}
