import { lintCopy } from '@yakini/ai'
import { hasPlaceholder } from '@yakini/sections'
import { TEMPLATE_PLAN_MAX_PAGES, type SiteDoc } from '@yakini/site-schema'
import { contrastRatio, AA, AA_LARGE, liveSectionEmpty, readableInk, surfaceTheme } from '@yakini/sections'
import { formsOf } from './forms'

/**
 * The pre-publish checklist (spec 11.1), as pure functions over a SiteDoc that already passed
 * loadSiteDoc (item 1). The server adds the items that need the database or the network
 * (ownership, takedown, plan, external links) in lib/server/publish.ts.
 */
export const DOC_MAX_BYTES = 200 * 1024
export const MAX_EXTERNAL_URLS = 20

export type CheckId =
  | 'schema_valid' | 'no_placeholders' | 'contact_info' | 'images_ok' | 'links_ok' | 'copy_lint' | 'forms_wired'
  | 'doc_size' | 'ownership' | 'not_taken_down' | 'plan_active'
  // D6 design check (blocking)
  | 'hero_image' | 'sections_filled' | 'contrast'
  // warnings
  | 'color_fallback' | 'hours' | 'seo_description' | 'risk_check' | 'empty_targets'
  | 'few_images' | 'menu_photos' | 'testimonials'

export type CheckItem = { id: CheckId; ok: boolean; blocking: boolean; label: string; detail?: string }

const LABELS: Record<CheckId, string> = {
  schema_valid: 'Your site file is complete',
  no_placeholders: 'Every “fill this in” spot is filled in',
  contact_info: 'Visitors have a way to reach you',
  images_ok: 'Every photo has a description and is yours to use',
  links_ok: 'Every link works',
  copy_lint: 'Wording check passed',
  forms_wired: 'Your forms are connected',
  doc_size: 'Your site is within the size limits',
  ownership: 'You confirmed this is your business',
  not_taken_down: 'Your site is available',
  plan_active: 'Your plan is active',
  hero_image: 'Your top photo is sharp on big screens',
  sections_filled: 'Every section on your pages has something in it',
  contrast: 'All text is easy to read',
  color_fallback: 'Text is easy to read on your colors',
  few_images: 'Your site has enough photos',
  menu_photos: 'Your menu has photos nearby',
  testimonials: 'Your site shows what customers say',
  hours: 'Your hours are listed',
  seo_description: 'Your site has a search description',
  risk_check: 'Safety check',
  empty_targets: 'Buttons go somewhere with something to see',
}

export const item = (id: CheckId, ok: boolean, blocking: boolean, detail?: string): CheckItem =>
  ({ id, ok, blocking, label: LABELS[id], ...(detail ? { detail } : {}) })

/** Every string the visitor can read (skips ids, keys, asset ids and URLs). */
export function visibleText(doc: SiteDoc): string[] {
  const out: string[] = []
  const skip = new Set(['id', 'pageId', 'sectionId', 'assetId', 'ogImageAssetId', 'formKey', 'url', 'kind', 'type', 'variant',
    'slug', 'kitId', 'locale', 'day', 'open', 'close', 'phone', 'email', 'mode', 'colorsSource', 'fontPair', 'emptyBehavior', 'portalRoomId'])
  const walk = (v: unknown, key: string | null): void => {
    if (typeof v === 'string') { if (!key || !skip.has(key)) out.push(v); return }
    if (Array.isArray(v)) { v.forEach((x) => walk(x, key === 'fields' || key === 'tags' ? key : null)); return }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k !== 'brand' && k !== 'integrations') walk(x, k) }
  }
  walk({ business: doc.business, nav: doc.nav, pages: doc.pages, footer: doc.footer, seo: doc.seo }, null)
  return out.filter((s) => s.trim().length > 0)
}

type Link = { kind: string; pageId?: string; sectionId?: string; url?: string }

/** Every LinkTarget object anywhere in the doc. */
export function linksIn(doc: SiteDoc): Link[] {
  const out: Link[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return
    const o = v as Record<string, unknown>
    if (typeof o.kind === 'string' && ['page', 'section', 'url', 'tel', 'mailto', 'booking', 'form'].includes(o.kind) &&
        ('pageId' in o || 'url' in o || 'phone' in o || 'email' in o || 'formKey' in o || o.kind === 'booking')) out.push(o as Link)
    for (const x of Object.values(o)) walk(x)
  }
  walk(doc)
  return out
}

/** Links to pages or sections that don't exist. */
export function brokenInternalLinks(doc: SiteDoc): string[] {
  const pages = new Map(doc.pages.map((p) => [p.id, new Set(p.sections.map((s) => s.id))]))
  const bad: string[] = []
  for (const l of linksIn(doc)) {
    if (l.kind === 'page' && !pages.has(l.pageId!)) bad.push(`page ${l.pageId}`)
    if (l.kind === 'section' && !pages.get(l.pageId!)?.has(l.sectionId!)) bad.push(`section ${l.pageId}#${l.sectionId}`)
  }
  for (const item of doc.nav.items) if (!pages.has(item.pageId)) bad.push(`menu link ${item.label}`)
  return bad
}

/** Section names that buttons point at but that show nothing yet on the live site. */
export function emptyLinkTargets(doc: SiteDoc): string[] {
  const out = new Set<string>()
  for (const l of linksIn(doc)) {
    if (l.kind !== 'section') continue
    const s = doc.pages.find((p) => p.id === l.pageId)?.sections.find((x) => x.id === l.sectionId)
    if (s && liveSectionEmpty(doc, s)) out.add(s.type.replace('_', ' '))
  }
  return [...out]
}

export function externalUrls(doc: SiteDoc): string[] {
  const urls = new Set<string>()
  for (const l of linksIn(doc)) if (l.kind === 'url' && l.url) urls.add(l.url)
  for (const s of doc.business.social ?? []) urls.add(s.url)
  return [...urls]
}

/** Every asset id the doc refers to. */
export function assetIdsIn(doc: SiteDoc): string[] {
  const ids = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      if ((k === 'assetId' || k === 'ogImageAssetId') && typeof x === 'string') ids.add(x)
      else walk(x)
    }
  }
  walk(doc)
  return [...ids]
}

/** Images whose description (alt) is empty. */
function imagesWithoutAlt(doc: SiteDoc): number {
  let n = 0
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return
    const o = v as Record<string, unknown>
    if (typeof o.assetId === 'string' && (typeof o.alt !== 'string' || !o.alt.trim())) n++
    for (const x of Object.values(o)) walk(x)
  }
  walk(doc)
  return n
}

/** D6: what the hero check needs to know about the site's own photos (from the asset rows). */
export type AssetInfo = { width: number; library: boolean }
export type DocCheckContext = {
  allowedAssetIds: ReadonlySet<string>
  maxPages?: number
  /** Kit sample photos (always pass the hero check, like library photos). */
  sampleIds?: ReadonlySet<string>
  /** The site's own photos: width and whether it is a kit library copy. */
  assets?: ReadonlyMap<string, AssetInfo>
  /**
   * D6 grandfathering (Clarence 2026-11-29): a site first published before the D6 design check
   * went live gets "empty section showing" as a warning; it blocks for every other site.
   */
  grandfathered?: boolean
}

/** When the D6 design check went live: sites first published before this are grandfathered. */
export const DESIGN_CHECK_SINCE = new Date('2026-11-30T00:00:00Z')

/** D6: hero photos must be at least this wide (kit and library photos pass). */
export const HERO_MIN_WIDTH = 1600
const HERO_SHOWS_IMAGE = new Set(['split', 'fullbleed', 'cinematic', 'editorial-split', 'collage'])

/** Visible heroes that show a photo too small for big screens (owner or imported photos under 1600 px). */
export function smallHeroPhotos(doc: SiteDoc, ctx: DocCheckContext): string[] {
  const out: string[] = []
  for (const p of doc.pages) for (const s of p.sections) {
    if (s.type !== 'hero' || s.hidden || !HERO_SHOWS_IMAGE.has(s.variant)) continue
    const img = (s.props as { image?: { assetId: string } }).image
    if (!img) continue // no photo: the typographic hero
    if (ctx.sampleIds?.has(img.assetId)) continue
    const a = ctx.assets?.get(img.assetId)
    if (a?.library) continue
    if (!a || a.width < HERO_MIN_WIDTH) out.push(p.title)
  }
  return out
}

/** Visible sections with nothing in them (the renderer would leave them out). */
export function emptyVisibleSections(doc: SiteDoc): { page: string; type: string }[] {
  const out: { page: string; type: string }[] = []
  for (const p of doc.pages) for (const s of p.sections) if (!s.hidden && s.type !== 'today' && liveSectionEmpty(doc, s)) out.push({ page: p.title, type: s.type })
  return out
}

/**
 * Text colors the page actually draws, checked against WCAG AA (4.5:1 text, 3:1 display). Never
 * changes a color: when a pair fails the owner picks a different shade.
 */
export function contrastFailures(doc: SiteDoc): string[] {
  const out: string[] = []
  const c = doc.brand.colors
  const pair = (name: string, fg: string, bg: string, min: number) => { if (contrastRatio(fg, bg) < min) out.push(name) }
  for (const r of ['primary', 'secondary', 'accent'] as const) pair(`text on your ${r} color`, readableInk(c[r]), c[r], AA)
  if (doc.style.preset === 'classic') {
    pair('body text', '#16130F', '#FFFFFF', AA)
  } else {
    const t = surfaceTheme(doc.brand, doc.style.surface)
    for (const step of t.steps.slice(0, 3)) {
      pair('body text', t.ink, step, AA)
      pair('quiet text', t.muted, step, AA)
      for (const r of ['primary', 'secondary', 'accent'] as const) { pair(`${r} text`, t.text[r], step, AA); pair(`${r} headings`, t.display[r], step, AA_LARGE) }
    }
  }
  return [...new Set(out)]
}

/** How many photos a visitor sees on the site (visible sections only). */
export function photoCount(doc: SiteDoc): number {
  let n = 0
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (!v || typeof v !== 'object') return
    const o = v as Record<string, unknown>
    if (typeof o.assetId === 'string' && typeof o.alt === 'string') n++
    for (const x of Object.values(o)) walk(x)
  }
  for (const p of doc.pages) for (const s of p.sections) if (!s.hidden) walk(s.props)
  return n
}
export const MIN_SITE_PHOTOS = 6


/** Items 2-8 of 11.1 plus the warnings, from the doc alone. */
export function docChecks(doc: SiteDoc, ctx: DocCheckContext): CheckItem[] {
  const text = visibleText(doc)
  const joined = text.join('\n')
  const items: CheckItem[] = [item('schema_valid', true, true)]

  const placeholders = text.filter(hasPlaceholder).length
  items.push(item('no_placeholders', placeholders === 0, true, placeholders ? `${placeholders} spot${placeholders === 1 ? '' : 's'} still say “fill this in”. They’re highlighted in the editor.` : undefined))

  const b = doc.business
  const hasForm = formsOf(doc).length > 0
  const contact = Boolean(b.name.trim()) && Boolean(b.phone || b.email || hasForm)
  items.push(item('contact_info', contact, true, contact ? undefined : 'Add a phone number, an email or a contact form.'))

  // D6 design check (blocking): sharp hero photo, no empty sections, readable text.
  const small = smallHeroPhotos(doc, ctx)
  items.push(item('hero_image', small.length === 0, true, small.length ? `The top photo on ${small.slice(0, 3).join(', ')} is smaller than ${HERO_MIN_WIDTH} pixels wide. Upload a bigger photo, or switch that top banner to the text-only style.` : undefined))
  const unfilled = emptyVisibleSections(doc)
  items.push(item('sections_filled', unfilled.length === 0, !ctx.grandfathered, unfilled.length ? `${unfilled.length} section${unfilled.length === 1 ? ' has' : 's have'} nothing in it yet (${unfilled.slice(0, 3).map((e) => `${e.type.replace('_', ' ')} on ${e.page}`).join(', ')}). Fill it in or hide it.` : undefined))
  const unreadable = contrastFailures(doc)
  items.push(item('contrast', unreadable.length === 0, true, unreadable.length ? `Some text is hard to read: ${unreadable.slice(0, 3).join(', ')}. Pick a darker or lighter shade in your colors.` : undefined))

  const noAlt = imagesWithoutAlt(doc)
  const foreign = assetIdsIn(doc).filter((id) => !ctx.allowedAssetIds.has(id)).length
  items.push(item('images_ok', noAlt === 0 && foreign === 0, true,
    noAlt ? `${noAlt} photo${noAlt === 1 ? ' needs' : 's need'} a short description.` : foreign ? 'A photo on your site isn’t one of yours. Replace it in the editor.' : undefined))

  const broken = brokenInternalLinks(doc)
  const notHttps = externalUrls(doc).filter((u) => !u.startsWith('https://'))
  items.push(item('links_ok', broken.length === 0 && notHttps.length === 0, true,
    broken.length ? `${broken.length} link${broken.length === 1 ? ' goes' : 's go'} to a page or section that no longer exists.` : notHttps.length ? 'Every outside link must start with https://' : undefined))

  // R7/R8: no vendor names, never "AI-built". (R9 is Yakini's own price line; a business's menu
  // and service prices are its content, so they are not checked here.)
  const lint = lintCopy(joined)
  items.push(item('copy_lint', lint.length === 0, true,
    lint.length ? `Please reword: “${[...new Set(lint.map((h) => h.term))].slice(0, 3).join('”, “')}”.` : undefined))

  const forms = formsOf(doc)
  const keys = forms.map((f) => f.formKey)
  const formsOk = keys.length === new Set(keys).size && keys.every((k) => /^[a-z0-9-]{1,40}$/.test(k))
  items.push(item('forms_wired', formsOk, true, formsOk ? undefined : 'Two forms share the same name. Please contact Yakini.'))

  const bytes = Buffer.byteLength(JSON.stringify(doc))
  const maxPages = ctx.maxPages ?? TEMPLATE_PLAN_MAX_PAGES
  items.push(item('doc_size', bytes <= DOC_MAX_BYTES && doc.pages.length <= maxPages, true,
    doc.pages.length > maxPages ? `Your plan includes ${maxPages} pages.` : bytes > DOC_MAX_BYTES ? 'Your site has too much text. Shorten a long section.' : undefined))

  // Warnings (never block): contrast falls back to black/white ink, hours, SEO description.
  const { primary, secondary, accent } = doc.brand.colors
  const lowContrast = [primary, secondary, accent].some((c) => Math.max(contrastRatio(c, '#ffffff'), contrastRatio(c, '#000000')) < AA)
  items.push(item('color_fallback', !lowContrast, false, lowContrast ? 'One of your colors is hard to read text on, so we use black or white text there. Your colors stay as they are.' : undefined))
  items.push(item('hours', Boolean(b.hours?.length), false, b.hours?.length ? undefined : 'Add your hours so visitors know when you’re open.'))
  const empty = emptyLinkTargets(doc)
  items.push(item('empty_targets', empty.length === 0, false, empty.length ? `A button goes to your ${empty.join(', ')} section, which has nothing in it yet, so it opens the page instead. Fill it in when you can.` : undefined))
  items.push(item('seo_description', Boolean(doc.seo.description?.trim()), false, doc.seo.description?.trim() ? undefined : 'Add a short description for search results.'))
  // D6 warnings: the owner can publish anyway.
  const photos = photoCount(doc)
  items.push(item('few_images', photos >= MIN_SITE_PHOTOS, false, photos >= MIN_SITE_PHOTOS ? undefined : `Your site shows ${photos} photo${photos === 1 ? '' : 's'}. Sites with ${MIN_SITE_PHOTOS} or more feel more complete.`))
  const menuPages = doc.pages.filter((p) => p.sections.some((s) => s.type === 'menu' && !s.hidden && !liveSectionEmpty(doc, s)))
  const bareMenus = menuPages.filter((p) => photoCount({ ...doc, pages: [p] }) === 0)
  items.push(item('menu_photos', bareMenus.length === 0, false, bareMenus.length ? `Your ${bareMenus[0].title} page has no photos. A few photos of your food help people choose.` : undefined))
  const hasReviews = doc.pages.some((p) => p.sections.some((s) => s.type === 'testimonials' && !s.hidden && !liveSectionEmpty(doc, s)))
  items.push(item('testimonials', hasReviews, false, hasReviews ? undefined : 'Add a few words from real customers when you have them.'))
  return items
}

export function blockingFailures(items: readonly CheckItem[]): CheckItem[] {
  return items.filter((i) => i.blocking && !i.ok)
}
