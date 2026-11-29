import { ctaIssues, fillerIn, headlineIssues, type StyleIssue } from '@yakini/ai'
import type { SiteDocContent } from '@yakini/site-schema'

/**
 * Design D6: when the writer's copy still breaks a style rule after its retries, only the offending
 * fields fall back to the kit's own copy (the rest of the writer's site is kept). Each fallback is
 * reported (kind and where, never the text) so it can be logged.
 */
export type StyleFallback = { kind: StyleIssue['kind']; where: string }

type Json = unknown
const at = (root: Json, path: readonly (string | number)[]): Json => path.reduce<Json>((v, k) => (v && typeof v === 'object' ? (v as Record<string | number, Json>)[k] : undefined), root)
function setAt(root: Json, path: readonly (string | number)[], value: Json) {
  const parent = at(root, path.slice(0, -1))
  if (parent && typeof parent === 'object') (parent as Record<string | number, Json>)[path[path.length - 1]] = value
}

/** Where a path points, for logs: "home hero headline", "menu page cta label". */
function where(content: SiteDocContent, path: readonly (string | number)[]): string {
  if (path[0] !== 'pages') return `${path[0]} ${path[path.length - 1]}`
  const page = content.pages[path[1] as number]
  const section = page?.sections[path[3] as number]
  return `${page?.slug || 'home'} ${section?.type ?? 'section'} ${path[path.length - 1]}`
}

/** The kit template's text at the same page, section type and field, if it follows the rules. */
function templateValue(content: SiteDocContent, template: SiteDocContent, path: readonly (string | number)[]): string | null {
  if (path[0] !== 'pages') { const v = at(template, path); return typeof v === 'string' ? v : null }
  const page = content.pages[path[1] as number]
  const section = page?.sections[path[3] as number]
  const tPage = template.pages.find((p) => p.slug === page?.slug)
  const tIndex = tPage?.sections.findIndex((s) => s.type === section?.type && s.id === section?.id) ?? -1
  const tSection = tIndex >= 0 ? tPage!.sections[tIndex] : tPage?.sections.find((s) => s.type === section?.type)
  if (!tSection) return null
  const v = at(tSection, path.slice(4))
  return typeof v === 'string' ? v : null
}

/** A plain button label for a target when the kit has none to lend. */
function genericLabel(content: SiteDocContent, target: Json): string {
  const t = target as { kind?: string; pageId?: string } | undefined
  if (t?.kind === 'tel') return 'Call us today'
  if (t?.kind === 'form') return 'Send us a message'
  if ((t?.kind === 'page' || t?.kind === 'section') && t.pageId) {
    const page = content.pages.find((p) => p.id === t.pageId)
    if (page && page.slug) return `See the ${page.title.toLowerCase()} page`.slice(0, 40)
    return 'Visit our home page'
  }
  return 'See more details'
}

/** Drops the sentences that carry filler; null when nothing is left. */
function withoutFiller(text: string): string | null {
  const kept = text.split(/(?<=[.!?])\s+/).filter((s) => fillerIn(s).length === 0).join(' ').trim()
  return kept || null
}

export function applyStyleFallback(content: SiteDocContent, issues: readonly StyleIssue[], template: SiteDocContent): { content: SiteDocContent; fallbacks: StyleFallback[] } {
  const out = structuredClone(content)
  const fallbacks: StyleFallback[] = []
  const seen = new Set<string>()
  for (const issue of issues) {
    const key = issue.path.join('.')
    if (seen.has(key)) continue
    seen.add(key)
    const fromKit = templateValue(out, template, issue.path)
    let value: string | null = null
    if (issue.kind === 'headline') value = fromKit && headlineIssues(fromKit, out.business.name).length === 0 ? fromKit : null
    else if (issue.kind === 'cta') value = fromKit && ctaIssues(fromKit).length === 0 ? fromKit : genericLabel(out, at(out, [...issue.path.slice(0, -1), 'target']))
    else value = fromKit && fillerIn(fromKit).length === 0 ? fromKit : withoutFiller(issue.text)
    if (value === null && issue.kind === 'headline') {
      const home = template.pages.find((p) => p.slug === '')?.sections.find((s) => s.type === 'hero')?.props as { headline?: string } | undefined
      value = home?.headline ?? null
    }
    if (value === null) continue
    setAt(out, issue.path, value)
    fallbacks.push({ kind: issue.kind, where: where(out, issue.path) })
  }
  return { content: out, fallbacks }
}
