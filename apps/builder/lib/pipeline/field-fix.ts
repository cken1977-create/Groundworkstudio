import { validateContentDetailed, type ContentIssue, type SiteDocContent } from '@yakini/site-schema'
import { at, deleteAt, pathKey, removeIndex, sentences, setAt, templateAt, type Path } from './json-path'

/**
 * Field-level repair of a writer's draft. A draft that is whole (right pages, sections and types)
 * but has a few bad fields (a headline 10 characters too long, a stray key, a missing label) is
 * fixed one field at a time instead of being thrown away for the kit template. Each fix is recorded
 * as a rule code and a JSON path (never the words), for logs.
 *
 * Anything structural (pages, section ids or types, links to missing pages, form keys) is not
 * repaired here: the caller sends it back to the writer, then falls back to the kit draft.
 */
export type FieldFixAction = 'kit' | 'trim' | 'drop' | 'remove_item' | 'drop_keys'
export type FieldFix = { rule: string; path: string; action: FieldFixAction }

export type FieldFixResult =
  | { ok: true; content: SiteDocContent; fixes: FieldFix[] }
  | { ok: false; structural: ContentIssue[]; fixes: FieldFix[] }

const SECTION_FIELDS = new Set(['variant', 'hidden'])
const HEADLINE_KEYS = new Set(['headline', 'heading', 'title', 'siteTitle', 'label', 'name'])
const MAX_ROUNDS = 8

/** True for a path that is plain content (repairable), false for the site's structure. */
export function isFieldPath(path: Path): boolean {
  const [a, b, c, d, e] = path
  if (a === 'pages') {
    if (typeof b !== 'number') return false
    if (c === 'title') return path.length === 3
    if (c === 'seo') return path.length >= 3
    if (c !== 'sections' || typeof d !== 'number') return false
    if (path.length === 5) return SECTION_FIELDS.has(String(e))
    if (e !== 'props' || path.length < 6) return false
    return path[5] !== 'formKey'
  }
  if (a === 'seo' || a === 'footer') return path.length >= 2
  if (a === 'business') return path.length >= 2 && b !== 'name'
  if (a === 'nav') return (b === 'cta' && path.length >= 2) || (b === 'items' && typeof c === 'number' && d === 'label' && path.length === 4)
  return false
}

const repairable = (i: ContentIssue) =>
  i.code === 'unrecognized_keys' ? (i.keys ?? []).every((k) => isFieldPath([...i.path, k])) : isFieldPath(i.path)

/** Whole sentences that fit, or a word-boundary cut; null if nothing sensible fits. */
export function trimTo(text: string, max: number): string | null {
  let out = ''
  for (const s of sentences(text)) {
    const next = out ? `${out} ${s}` : s
    if (next.length > max) break
    out = next
  }
  if (out) return out
  const cut = text.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,;:–—-]+$/, '')
  return cut.length >= Math.min(12, max) && cut.length <= max ? cut : null
}

/** The nearest array element inside the section props / object that holds this path. */
function enclosingItem(path: Path): Path | null {
  const start = path[0] === 'pages' ? 6 : 1
  for (let i = path.length - 1; i >= start; i--) if (typeof path[i] === 'number') return path.slice(0, i + 1)
  return null
}

type Step = { action: FieldFixAction; apply: (root: unknown) => boolean }

function plan(root: unknown, template: SiteDocContent, issue: ContentIssue): Step[] {
  const path = issue.path
  if (issue.code === 'unrecognized_keys') {
    return [{ action: 'drop_keys', apply: (r) => (issue.keys ?? []).map((k) => deleteAt(r, [...path, k])).some(Boolean) }]
  }
  const steps: Step[] = []
  const current = at(root, path)
  const max = (issue as { maximum?: unknown }).maximum
  const key = String(path[path.length - 1])
  if (issue.code === 'too_big' && typeof current === 'string' && typeof max === 'number' && !HEADLINE_KEYS.has(key)) {
    steps.push({ action: 'trim', apply: (r) => { const t = trimTo(String(at(r, path) ?? ''), max); return t !== null && setAt(r, path, t) } })
  }
  const fromKit = templateAt(root, template, path)
  if (fromKit !== undefined && JSON.stringify(fromKit) !== JSON.stringify(current)) {
    steps.push({ action: 'kit', apply: (r) => setAt(r, path, structuredClone(fromKit)) })
  }
  if (typeof path[path.length - 1] === 'string') steps.push({ action: 'drop', apply: (r) => deleteAt(r, path) })
  const item = enclosingItem(path)
  if (item) steps.push({ action: 'remove_item', apply: (r) => removeIndex(r, item) })
  return steps
}

/**
 * Repairs every failing content field, a few rounds at most (one fix can reveal the next). Each
 * failing place tries, in order: trim to fit (long body text), the kit's own value there, leaving
 * an optional field out, then dropping the list item it belongs to.
 */
export function fixFields(candidate: unknown, template: SiteDocContent): FieldFixResult {
  const root = structuredClone(candidate)
  const tried = new Map<string, number>()
  const fixes = new Map<string, FieldFix>()
  const done = () => [...fixes.values()]
  for (let round = 0; round <= MAX_ROUNDS; round++) {
    const v = validateContentDetailed(root)
    if (v.ok) return { ok: true, content: v.content, fixes: done() }
    const structural = v.issues.filter((i) => !repairable(i))
    if (structural.length || round === MAX_ROUNDS) return { ok: false, structural: structural.length ? structural : v.issues, fixes: done() }
    const removals: { path: Path; fix: FieldFix; step: Step }[] = []
    const seen = new Set<string>()
    let progressed = false
    for (const issue of v.issues) {
      const k = `${issue.code}:${pathKey(issue.path)}`
      if (seen.has(pathKey(issue.path))) continue
      seen.add(pathKey(issue.path))
      const steps = plan(root, template, issue)
      let n = tried.get(k) ?? 0
      while (n < steps.length) {
        const step = steps[n++]
        const fix = { rule: issue.code, path: pathKey(issue.path), action: step.action }
        if (step.action === 'remove_item') { removals.push({ path: issue.path, fix, step }); break }
        if (step.apply(root)) { fixes.set(fix.path, fix); progressed = true; break }
      }
      tried.set(k, n)
    }
    // Remove list items last, deepest/highest index first, so earlier removals don't shift later ones.
    removals.sort((x, y) => pathKey(y.path).localeCompare(pathKey(x.path), 'en', { numeric: true }))
    const removed = new Set<string>()
    for (const r of removals) {
      const item = pathKey(enclosingItem(r.path) ?? [])
      if (removed.has(item)) continue
      removed.add(item)
      if (r.step.apply(root)) { fixes.set(r.fix.path, r.fix); progressed = true }
    }
    if (!progressed) return { ok: false, structural: v.issues, fixes: done() }
  }
  return { ok: false, structural: [], fixes: done() }
}
