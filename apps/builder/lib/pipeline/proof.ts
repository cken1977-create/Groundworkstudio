import type { SiteDocContent } from '@yakini/site-schema'
import { describePath, type Reason } from './field-check'

/**
 * No invented proof (Clarence, after the D6 live drafts): the writer may not make up reviews,
 * testimonials, ratings, quotes or item details. On a new draft from the model, keep only what the
 * owner supplied: a review is kept only when its words are in the business details or the owner's
 * own site text; a menu tag ("spicy"), a price or a number in the stats band only when the
 * business details or site text say so. Everything else is removed; a section left empty is hidden
 * when the draft is stored (hideEmptySections).
 *
 * Runs on model output only: never on the kit draft, and never on anything the owner edits.
 */
const norm = (s: string) => s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[“”"]/g, '').replace(/[^\p{L}\p{N}'$.,% ]+/gu, ' ').replace(/\s+/g, ' ').trim()

const TAG_WORDS: Record<string, string[]> = {
  spicy: ['spicy', 'spice', 'hot sauce', 'chili', 'chile', 'jalapeño', 'jalapeno', 'habanero', 'heat'],
  veg: ['vegetarian', 'vegan', 'veggie', 'plant-based', 'plant based', 'meatless'],
  gf: ['gluten-free', 'gluten free', 'celiac', 'gf'],
}

/** The text the owner gave us: the business details and their own site's words. */
export function proofSource(facts: unknown, siteText: string): string {
  return norm(`${JSON.stringify(facts ?? {})} ${siteText}`)
}

export function stripInventedProof(content: SiteDocContent, source: string): { content: SiteDocContent; removed: Reason[] } {
  const out = structuredClone(content)
  const removed: Reason[] = []
  // A [[ ]] placeholder is the kit asking the owner for the real thing, not a claim: it stays.
  const said = (s: string) => { if (s.includes('[[')) return true; const n = norm(s); return n.length > 0 && source.includes(n) }
  out.pages.forEach((p, pi) => p.sections.forEach((s, si) => {
    const base: (string | number)[] = ['pages', pi, 'sections', si, 'props']
    if (s.type === 'testimonials') {
      const props = s.props as { items: { quote: string; name: string }[] }
      const kept = props.items.filter((it, i) => {
        if (said(it.quote)) return true
        removed.push({ rule: 'invented_review', path: describePath(out, [...base, 'items', i]) })
        return false
      })
      props.items = kept
    }
    if (s.type === 'stats') {
      const props = s.props as { items: { value: string; label: string }[] }
      props.items = props.items.filter((it, i) => {
        if (said(it.value)) return true
        removed.push({ rule: 'invented_stat', path: describePath(out, [...base, 'items', i]) })
        return false
      })
    }
    if (s.type === 'menu') {
      const props = s.props as { categories: { items: { price?: string; tags?: string[] }[] }[] }
      props.categories.forEach((c, ci) => c.items.forEach((it, ii) => {
        const at = [...base, 'categories', ci, 'items', ii]
        if (it.tags?.length) {
          const tags = it.tags.filter((t) => (TAG_WORDS[t] ?? [t]).some((w) => source.includes(norm(w))))
          if (tags.length !== it.tags.length) removed.push({ rule: 'invented_item_detail', path: describePath(out, [...at, 'tags']) })
          if (tags.length) it.tags = tags
          else delete it.tags
        }
        if (it.price && !said(it.price)) {
          removed.push({ rule: 'invented_item_detail', path: describePath(out, [...at, 'price']) })
          delete it.price
        }
      }))
    }
  }))
  return { content: out, removed }
}
