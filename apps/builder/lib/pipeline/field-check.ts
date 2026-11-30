import { injectionHits, lintCopy, styleIssues } from '@yakini/ai'
import type { SiteDocContent } from '@yakini/site-schema'
import { applyStyleFallback } from './copy-fallback'

/**
 * Field-level rules on a draft whose structure is already valid (the copy rules of spec 8.8 and the
 * D6 style rules). A breach here never costs the whole draft: after the retries, only the offending
 * fields take the kit's copy (or a [[ ]] placeholder the owner fills in), and the rest of the
 * writer's site is kept.
 *
 * Everything these return for logs is a rule name and a field path built from page and section ids
 * ("home/hero/headline"). Never the copy itself.
 */
export type FieldRule = 'headline' | 'filler' | 'cta' | 'accent' | 'copy_lint' | 'injection'
export type FieldIssue = { rule: FieldRule; path: (string | number)[]; message: string }
/** A logged reason: which rule, and where. No copy text. */
export type Reason = { rule: string; path: string }

type Json = unknown
const at = (root: Json, path: readonly (string | number)[]): Json => path.reduce<Json>((v, k) => (v && typeof v === 'object' ? (v as Record<string | number, Json>)[k] : undefined), root)
function setAt(root: Json, path: readonly (string | number)[], value: Json) {
  const parent = at(root, path.slice(0, -1))
  if (parent && typeof parent === 'object') (parent as Record<string | number, Json>)[path[path.length - 1]] = value
}

/** Every string with its path, skipping the business name (a cafe called "React Coffee" is its own). */
function strings(v: Json, path: (string | number)[], out: { path: (string | number)[]; text: string }[]) {
  if (typeof v === 'string') out.push({ path, text: v })
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, [...path, i], out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, [...path, k], out)
  return out
}

/** Every field-level problem in a structurally valid draft. */
export function fieldIssues(content: SiteDocContent): FieldIssue[] {
  const out: FieldIssue[] = styleIssues(content).map((i) => ({ rule: i.kind, path: i.path, message: i.message }))
  const name = content.business.name.toLowerCase()
  const all = strings({ ...content, business: { ...content.business, name: '' } }, [], [])
  for (const { path, text } of all) {
    const key = path[path.length - 1]
    if (key !== 'headline' && key !== 'heading' && /\*[^*\s][^*\n]*\*/.test(text)) {
      out.push({ rule: 'accent', path, message: `Only a headline or heading can mark an *accent phrase*; remove the asterisks from: "${text.slice(0, 80)}"` })
    }
    for (const h of lintCopy(text).filter((x) => !name.includes(x.term.toLowerCase()))) {
      out.push({ rule: 'copy_lint', path, message: `Do not write "${h.term}" anywhere on the site (found in: "${text.slice(0, 80)}")` })
    }
    for (const p of injectionHits(text)) out.push({ rule: 'injection', path, message: `Remove text copied from instructions on the website ("${p}")` })
  }
  return out
}

/** "home/hero/headline", "nav/cta/label", "menu/menu/categories/0/items/2/tags": ids and keys, never copy. */
export function describePath(content: SiteDocContent, path: readonly (string | number)[]): string {
  if (path[0] !== 'pages') return path.join('/')
  const page = content.pages[path[1] as number]
  const section = page?.sections[path[3] as number]
  const rest = path.slice(5)
  return [page?.id ?? `page${String(path[1])}`, section?.id ?? `section${String(path[3])}`, ...rest].join('/').slice(0, 160)
}

/** The kit template's text at the same page, section and field, if it exists and passes every rule there. */
function kitText(content: SiteDocContent, template: SiteDocContent, path: readonly (string | number)[]): string | null {
  let v: Json
  if (path[0] !== 'pages') v = at(template, path)
  else {
    const page = content.pages[path[1] as number]
    const section = page?.sections[path[3] as number]
    const tPage = template.pages.find((p) => p.id === page?.id)
    const tSection = tPage?.sections.find((s) => s.id === section?.id) ?? tPage?.sections.find((s) => s.type === section?.type)
    v = tSection ? at(tSection, path.slice(4)) : undefined
  }
  return typeof v === 'string' ? v : null
}

const PLACEHOLDER = '[[Add your own words here]]'

/**
 * After the retries: fix only the fields that still break a rule. Style breaches use the D6 kit
 * fallback; anything still broken takes the kit's text at that field when it is clean, else a
 * placeholder (which the publish check makes the owner fill in). Returns the fixed draft and one
 * reason per changed field, or `remaining` when something could not be cleared.
 */
export function fixFields(content: SiteDocContent, issues: readonly FieldIssue[], template: SiteDocContent): { content: SiteDocContent; fallbacks: Reason[]; remaining: Reason[] } {
  const style = issues.filter((i) => i.rule === 'headline' || i.rule === 'filler' || i.rule === 'cta')
  const styled = applyStyleFallback(content, style.map((i) => ({ kind: i.rule as 'headline' | 'filler' | 'cta', path: i.path, text: String(at(content, i.path) ?? ''), message: i.message })), template)
  const out = styled.content
  const fallbacks = new Map<string, Reason>()
  for (const i of style) if (at(out, i.path) !== at(content, i.path)) fallbacks.set(i.path.join('.'), { rule: i.rule, path: describePath(out, i.path) })

  // Whatever is still broken (style that had no kit copy, accents, banned words, injected text).
  for (let pass = 0; pass < 2; pass++) {
    const left = fieldIssues(out)
    if (!left.length) break
    for (const i of left) {
      const key = i.path.join('.')
      const current = at(out, i.path)
      if (typeof current !== 'string') continue
      let value: string
      if (i.rule === 'accent') value = current.replace(/\*/g, '')
      else {
        const fromKit = kitText(out, template, i.path)
        const probe = structuredClone(out)
        if (fromKit !== null) setAt(probe, i.path, fromKit)
        const clean = fromKit !== null && !fieldIssues(probe).some((x) => x.path.join('.') === key)
        value = clean ? fromKit! : (i.rule === 'cta' ? 'See more details' : PLACEHOLDER)
      }
      setAt(out, i.path, value)
      fallbacks.set(key, { rule: i.rule, path: describePath(out, i.path) })
    }
  }
  const remaining = fieldIssues(out).map((i) => ({ rule: i.rule, path: describePath(out, i.path) }))
  return { content: out, fallbacks: [...fallbacks.values()], remaining }
}
