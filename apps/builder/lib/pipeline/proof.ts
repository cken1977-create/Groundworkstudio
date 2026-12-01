import type { SiteDocContent } from '@yakini/site-schema'
import { deleteAt, pathKey, sentences, setAt, stringsWithPaths, templateAt, type Path } from './json-path'

/**
 * Invented proof never reaches a draft. The writer is told not to make up reviews, ratings,
 * awards, years in business, customer counts, licences, staff or prices; this enforces it.
 * A claim stays only when the same words are in what the business told us (the owner's form or
 * their own website). Everything else is removed: testimonials and team members that aren't on
 * their site, prices that aren't, menu tags and stats-band values that aren't, and the sentences
 * that carry an unsupported claim. Removals are reported as kinds and JSON paths only (never the
 * words), for logs.
 */
export type ProofKind = 'testimonial' | 'staff' | 'price' | 'claim' | 'tag' | 'stat'
export type ProofRemoval = { kind: ProofKind; path: string }

/** Proof-shaped phrases. Questions ("Are you insured?") are never claims and are skipped. */
const CLAIMS: RegExp[] = [
  /\b\d(?:\.\d)?\s*-?\s*stars?\b/i,
  /\bfive[- ]stars?\b/i,
  /\b\d(?:\.\d)?\s*(?:out of|\/)\s*5\b/i,
  /\b(?:top|highest|best)[- ]rated\b/i,
  /\brated\s+(?:#\s?\d|number one|the best|top|\d)/i,
  /\b\d[\d,]*\+?\s+(?:(?:five|5)[- ]star\s+|happy\s+|glowing\s+|verified\s+)?(?:reviews?|ratings?|testimonials?)\b/i,
  /\baward[- ]winning\b/i,
  /\bawards?\b/i,
  /\bvoted\b/i,
  /\bbest\s+(?:in|of)\s+(?:town|the city|the county|the state|[A-Z][a-z]+)/,
  /#\s?1\b/,
  /\bnumber one\b/i,
  /\bsince\s+(?:19|20)\d{2}\b/i,
  /\b(?:over|more than|nearly|almost)?\s*\d+\+?\s*(?:-\s*)?years?\b(?!\s*old)/i,
  /\b(?:decades|generations)\s+of\b/i,
  /\b\d[\d,]*\+?\s+(?:happy\s+|satisfied\s+|loyal\s+|repeat\s+)?(?:customers|clients|families|homes|jobs|projects|students|graduates|guests|events|trees|meals)\b/i,
  /\b(?:fully\s+|state[- ])?(?:licensed|certified|bonded|accredited|insured)\b/i,
  /\b(?:featured|as seen)\s+(?:in|on)\b/i,
]

/** Lowercase words and numbers only, so "Since 1998!" matches "since 1998". */
export const normalize = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9$.#/' ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Accent-folded form for tag synonyms ("jalapeño" matches "jalapeno"). */
const normalizeTag = (s: string) => normalize(s.normalize('NFD').replace(/\p{M}+/gu, ''))

/** Menu tag ids (veg, spicy, gf) and the words that mean the same thing in the owner's text. */
const TAG_WORDS: Record<string, string[]> = {
  spicy: ['spicy', 'spice', 'hot sauce', 'chili', 'chile', 'jalapeño', 'jalapeno', 'habanero', 'heat'],
  veg: ['vegetarian', 'vegan', 'veggie', 'plant-based', 'plant based', 'meatless'],
  gf: ['gluten-free', 'gluten free', 'celiac', 'gf'],
}

function tagBacked(tag: string, source: string): boolean {
  return (TAG_WORDS[tag] ?? [tag]).some((w) => source.includes(normalizeTag(w)))
}

const withoutPlaceholders = (s: string) => s.replace(/\[\[[^\]]*\]\]/g, ' ')
const hasPlaceholder = (s: string) => /\[\[[^\]]*\]\]/.test(s)

/** The claims in a sentence that the business's own words don't back up. */
function unsupported(sentence: string, source: string): string[] {
  const text = withoutPlaceholders(sentence)
  if (/\?\s*$/.test(text.trim())) return []
  const out: string[] = []
  for (const re of CLAIMS) {
    const m = text.match(re)
    if (m && !source.includes(normalize(m[0]))) out.push(m[0])
  }
  return out
}

/** Every number in a price is on their site or form ("$12" backs "$12.00"). */
function priceBacked(price: string, rawSource: string): boolean {
  if (hasPlaceholder(price)) return true
  const nums = price.match(/\d[\d,]*(?:\.\d+)?/g)
  if (!nums) return true
  return nums.every((n) => {
    const plain = n.replace(/,/g, '').replace(/\.0+$/, '')
    const re = new RegExp(`(^|[^\\d.])${plain.replace('.', '\\.')}(?:\\.0+)?(?![\\d])`)
    return re.test(rawSource.replace(/,(?=\d{3})/g, ''))
  })
}

/** Keys that are never prose (ids, links, images, forms) and are left to other checks. */
const SKIP_KEYS = new Set(['id', 'pageId', 'sectionId', 'assetId', 'url', 'phone', 'email', 'formKey', 'kind', 'type', 'variant', 'slug', 'price', 'consentText', 'fields', 'day', 'start', 'end', 'open', 'close'])

export function stripInventedProof(content: SiteDocContent, sources: string, template: SiteDocContent): { content: SiteDocContent; removed: ProofRemoval[] } {
  const out = structuredClone(content)
  const source = normalize(sources)
  const removed: ProofRemoval[] = []
  const known = (s: string) => hasPlaceholder(s) || (normalize(s).length > 0 && source.includes(normalize(s)))

  out.pages.forEach((page, i) => page.sections.forEach((s, j) => {
    const base: Path = ['pages', i, 'sections', j, 'props']
    if (s.type === 'testimonials') {
      const keep = s.props.items.filter((t, k) => {
        const ok = known(t.quote) && known(t.name)
        if (!ok) removed.push({ kind: 'testimonial', path: pathKey([...base, 'items', k]) })
        return ok
      })
      s.props = { ...s.props, items: keep }
    }
    if (s.type === 'team') {
      const keep = s.props.members.filter((m, k) => {
        const ok = known(m.name)
        if (!ok) removed.push({ kind: 'staff', path: pathKey([...base, 'members', k]) })
        return ok
      })
      s.props = { ...s.props, members: keep }
    }
    if (s.type === 'stats') {
      const keep = s.props.items.filter((it, k) => {
        const ok = known(it.value)
        if (!ok) removed.push({ kind: 'stat', path: pathKey([...base, 'items', k]) })
        return ok
      })
      s.props = { ...s.props, items: keep }
    }
    if (s.type === 'menu') s.props.categories.forEach((c, ci) => c.items.forEach((item, k) => {
      if (item.price && !priceBacked(item.price, sources)) { delete item.price; removed.push({ kind: 'price', path: pathKey([...base, 'categories', ci, 'items', k, 'price']) }) }
      if (item.tags?.length) {
        const tags = item.tags.filter((t) => tagBacked(t, source))
        if (tags.length !== item.tags.length) removed.push({ kind: 'tag', path: pathKey([...base, 'categories', ci, 'items', k, 'tags']) })
        if (tags.length) item.tags = tags
        else delete item.tags
      }
    }))
    if (s.type === 'services') s.props.items.forEach((item, k) => {
      if (item.price && !priceBacked(item.price, sources)) { delete item.price; removed.push({ kind: 'price', path: pathKey([...base, 'items', k, 'price']) }) }
    })
  }))

  // Sentences carrying an unsupported claim, anywhere in the words of the site.
  const scan = (root: unknown, prefix: Path) => {
    for (const { path, text } of stringsWithPaths(root, [...prefix])) {
      if (path.slice(prefix.length).some((k) => typeof k === 'string' && SKIP_KEYS.has(k))) continue
      const parts = sentences(text)
      const kept = parts.filter((p) => unsupported(p, source).length === 0)
      if (kept.length === parts.length) continue
      removed.push({ kind: 'claim', path: pathKey(path) })
      const rest = kept.join(' ').trim()
      if (rest) { setAt(out, path, rest); continue }
      // Nothing true left: the kit's words for that place if they make no claims, else leave it out.
      const fromKit = templateAt(out, template, path)
      if (typeof fromKit === 'string' && unsupported(fromKit, source).length === 0) setAt(out, path, fromKit)
      else if (!deleteAt(out, path)) setAt(out, path, '[[Add your own words here]]')
    }
  }
  out.pages.forEach((p, i) => {
    p.sections.forEach((sec, j) => scan(sec.props, ['pages', i, 'sections', j, 'props']))
    if (p.seo) scan(p.seo, ['pages', i, 'seo'])
  })
  if (out.business.tagline) scan(out.business.tagline, ['business', 'tagline'])
  if (out.business.serviceArea) scan(out.business.serviceArea, ['business', 'serviceArea'])
  scan(out.seo, ['seo'])
  return { content: out, removed }
}
