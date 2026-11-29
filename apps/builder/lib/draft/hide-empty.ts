import { liveSectionEmpty } from '@yakini/sections/empty'
import type { SiteDoc } from '@yakini/site-schema'

/**
 * New drafts (design D6): every section with nothing in it yet starts hidden, so nothing empty is
 * left showing and the publish check's "every section has something in it" holds from the start.
 * Owner-only content (reviews, numbers, weekly stops, photos...) stays hidden until it is filled;
 * the finish strip still points at it, and filling it shows it (packages/edits applyOps).
 * Existing sites are never changed by this.
 */
const NEVER_AUTO_HIDDEN = new Set(['header', 'footer', 'hero', 'today'])

export function hideEmptySections(doc: SiteDoc): SiteDoc {
  const out = structuredClone(doc)
  for (const p of out.pages) for (const s of p.sections) {
    if (!s.hidden && !NEVER_AUTO_HIDDEN.has(s.type) && liveSectionEmpty(out, s)) s.hidden = true
  }
  return out
}
