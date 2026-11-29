import type { Page, RichText, SiteDoc } from '@yakini/site-schema'

/**
 * When a section has nothing to show (plain functions, no React), shared by the renderer, the
 * publish check and the edit engine (D6: new drafts hide empty sections; filling one shows it).
 */
export function richTextHasWords(value: RichText): boolean {
  return value.some((b) => b.children.some((c) => c.text.trim().length > 0))
}

/**
 * True when a section shows nothing on a live site (hidden, or nothing filled in yet), mirroring
 * each section's own empty rule. Links to such a section go to its page instead of a dead anchor,
 * and the publish checklist flags them (spec 11.1 item 5).
 */
export function liveSectionEmpty(doc: SiteDoc, s: Page['sections'][number], hasToday = false): boolean {
  if (s.hidden) return true
  const b = doc.business
  switch (s.type) {
    case 'about': return !s.props.image && !richTextHasWords(s.props.body)
    case 'services': case 'testimonials': case 'faq': return s.props.items.length === 0
    case 'menu': return !s.props.categories.some((c) => c.items.length > 0)
    case 'schedule': return s.props.stops.length === 0
    case 'gallery': return s.props.images.length === 0
    case 'team': return s.props.members.length === 0
    case 'ticker': return s.props.items.filter((t) => t.trim()).length < 3
    case 'stats': return s.props.items.length < 2
    case 'feature_rows': return s.props.items.length === 0
    case 'hours_location': return !((b.hours?.length ?? 0) > 0 || b.address || b.phone || b.serviceArea)
    case 'today': return !hasToday && (s.props.emptyBehavior === 'hide' || !s.props.emptyText)
    default: return false
  }
}

