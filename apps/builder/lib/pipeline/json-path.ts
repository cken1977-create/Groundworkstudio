import type { SiteDocContent } from '@yakini/site-schema'

/** Small helpers for reading and writing one value inside untrusted, possibly malformed JSON. */
export type Path = readonly (string | number)[]
type Json = unknown

export const at = (root: Json, path: Path): Json =>
  path.reduce<Json>((v, k) => (v && typeof v === 'object' ? (v as Record<string | number, Json>)[k] : undefined), root)

export function setAt(root: Json, path: Path, value: Json): boolean {
  const parent = at(root, path.slice(0, -1))
  if (!parent || typeof parent !== 'object') return false
  ;(parent as Record<string | number, Json>)[path[path.length - 1]] = value
  return true
}

/** Removes a key from its parent object (not from an array). */
export function deleteAt(root: Json, path: Path): boolean {
  const parent = at(root, path.slice(0, -1))
  const key = path[path.length - 1]
  if (!parent || typeof parent !== 'object' || Array.isArray(parent) || !(key in (parent as object))) return false
  delete (parent as Record<string | number, Json>)[key]
  return true
}

/** Removes the array element at `path` (the last step must be an index). */
export function removeIndex(root: Json, path: Path): boolean {
  const arr = at(root, path.slice(0, -1))
  const i = path[path.length - 1]
  if (!Array.isArray(arr) || typeof i !== 'number' || i < 0 || i >= arr.length) return false
  arr.splice(i, 1)
  return true
}

/** A log-safe place name: the JSON path only, never the text at it. */
export const pathKey = (path: Path) => path.join('.')

/**
 * The kit template's value for the same place: same page (by id, then address), same section
 * (by type and id, then type), same field. `undefined` when the kit has nothing there.
 */
export function templateAt(content: Json, template: SiteDocContent, path: Path): Json {
  if (path[0] !== 'pages') return clone(at(template, path))
  const page = at(content, path.slice(0, 2)) as { id?: unknown; slug?: unknown } | undefined
  const tPage = template.pages.find((p) => p.id === page?.id) ?? template.pages.find((p) => p.slug === page?.slug)
  if (!tPage) return undefined
  if (path[2] !== 'sections' || path.length < 4) return clone(at(tPage, path.slice(2)))
  const section = at(content, path.slice(0, 4)) as { id?: unknown; type?: unknown } | undefined
  const tSection = tPage.sections.find((s) => s.type === section?.type && s.id === section?.id) ?? tPage.sections.find((s) => s.type === section?.type)
  if (!tSection) return undefined
  return clone(at(tSection, path.slice(4)))
}

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v))

/** Every string in a value with its path. */
export function stringsWithPaths(v: Json, path: (string | number)[] = [], out: { path: (string | number)[]; text: string }[] = []) {
  if (typeof v === 'string') out.push({ path, text: v })
  else if (Array.isArray(v)) v.forEach((x, i) => stringsWithPaths(x, [...path, i], out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) stringsWithPaths(x, [...path, k], out)
  return out
}

/** Splits prose into sentences (keeps the end punctuation). */
export const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 0)
