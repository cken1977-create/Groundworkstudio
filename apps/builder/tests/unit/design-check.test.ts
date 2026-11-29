import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyOps } from '@yakini/edits'
import { brandFor, buildKitDraft, kitDefinition } from '@yakini/kits'
import { loadSiteDoc, type SiteDoc } from '@yakini/site-schema'
import { hideEmptySections } from '@/lib/draft/hide-empty'
import { contrastFailures, docChecks, emptyVisibleSections, HERO_MIN_WIDTH, MIN_SITE_PHOTOS, smallHeroPhotos } from '@/lib/publish/checks'
import { api, filledDoc, jar, readySite } from './browser'

/**
 * Design D6 publish check. Blocking: no [[ ]] anywhere, a sharp hero photo (kit and library photos
 * pass; the owner's own and imported photos need 1600 px) or the typographic hero, nothing empty
 * left showing, readable text (blocks only, never changes a color), photos described. Warnings
 * (fewer than 6 photos, a menu with no photos, no reviews) never stop a publish.
 */
vi.mock('next/headers', async () => (await import('./browser')).headersMock)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))
beforeAll(() => { vi.stubEnv('OPERATOR_EMAIL', 'ops@yakini.example'); vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '') })
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => jar.clear())

const samples = new Set((kitDefinition('food-truck')!.sampleImages ?? []).map((i) => i.assetId))
const OWN = '11111111-2222-4333-8444-555555555555'
const homeHero = (d: SiteDoc) => d.pages.find((p) => p.slug === '')!.sections.find((s) => s.type === 'hero')!
const check = (d: SiteDoc, id: string, extra: Parameters<typeof docChecks>[1] = { allowedAssetIds: new Set([...samples, OWN]), sampleIds: samples }) => docChecks(d, extra).find((i) => i.id === id)!

describe('blocking items', () => {
  it('leftover [[ ]] text anywhere blocks, even in a hidden section', () => {
    const d = filledDoc()
    const hidden = d.pages.flatMap((p) => p.sections).find((s) => s.hidden && s.type === 'testimonials')!
    ;(hidden.props as { heading: string }).heading = '[[Add a heading]]'
    expect(check(d, 'no_placeholders')).toMatchObject({ ok: false, blocking: true })
  })
  it('a section left showing with nothing in it blocks; hidden empty sections do not', () => {
    const d = filledDoc()
    expect(emptyVisibleSections(d)).toEqual([])
    const reviews = d.pages.flatMap((p) => p.sections).find((s) => s.type === 'testimonials')!
    reviews.hidden = false
    expect(check(d, 'sections_filled')).toMatchObject({ ok: false, blocking: true })
    expect(check(d, 'sections_filled').detail).toMatch(/Fill it in or hide it/)
  })
  it('hero: kit and library photos pass, the typographic hero passes, the owner’s photo needs 1600 px', () => {
    const d = filledDoc()
    expect(smallHeroPhotos(d, { allowedAssetIds: samples, sampleIds: samples })).toEqual([])
    homeHero(d).props = { ...homeHero(d).props, image: { assetId: OWN, alt: 'Our truck' } }
    const own = (width: number, library = false) => ({ allowedAssetIds: new Set([...samples, OWN]), sampleIds: samples, assets: new Map([[OWN, { width, library }]]) })
    expect(check(d, 'hero_image', own(1280))).toMatchObject({ ok: false, blocking: true })
    expect(check(d, 'hero_image', own(1280)).detail).toMatch(/Upload a bigger photo, or switch that top banner to the text-only style/)
    expect(check(d, 'hero_image', own(HERO_MIN_WIDTH)).ok).toBe(true)
    expect(check(d, 'hero_image', own(900, true)).ok).toBe(true) // a kit library copy
    const typographic = structuredClone(d)
    delete (homeHero(typographic).props as { image?: unknown }).image
    expect(check(typographic, 'hero_image', own(1280)).ok).toBe(true)
  })
  it('contrast blocks on unreadable drawn text and never changes the owner’s colors', () => {
    for (const colors of [{ primary: '#9A3412', secondary: '#15130F', accent: '#F59E0B' }, { primary: '#FFE600', secondary: '#FAFAFA', accent: '#FFFFFF' }, { primary: '#777777', secondary: '#888888', accent: '#999999' }]) {
      for (const style of [{ preset: 'classic' as const, surface: 'light' as const }, { preset: 'signature' as const, surface: 'dark' as const }, { preset: 'clean' as const, surface: 'light' as const }]) {
        const d = filledDoc()
        d.brand = { ...d.brand, colors }
        d.style = { ...d.style, ...style }
        const before = JSON.stringify(d)
        const c = check(d, 'contrast')
        expect(c.blocking).toBe(true)
        expect(c.ok).toBe(contrastFailures(d).length === 0)
        expect(JSON.stringify(d)).toBe(before) // the check never touches colors
      }
    }
  })
  it('a photo with no description blocks', () => {
    const d = filledDoc()
    ;(homeHero(d).props as { image: { alt: string } }).image.alt = ' '
    expect(check(d, 'images_ok')).toMatchObject({ ok: false, blocking: true })
  })
})

describe('warnings never block', () => {
  it('fewer than 6 photos, a menu with no photos and no reviews are warnings only', () => {
    const d = filledDoc()
    const items = docChecks(d, { allowedAssetIds: samples, sampleIds: samples })
    const w = (id: string) => items.find((i) => i.id === id)!
    expect(w('few_images')).toMatchObject({ blocking: false })
    expect(w('menu_photos')).toMatchObject({ blocking: false })
    expect(w('testimonials')).toMatchObject({ ok: false, blocking: false })
    expect(MIN_SITE_PHOTOS).toBe(6)
    expect(items.filter((i) => i.blocking && !i.ok)).toEqual([])
  })
})

describe('publishing (acceptance)', () => {
  const publish = async (siteId: string) => {
    const { POST } = await import('@/app/api/sites/[siteId]/publish/route')
    const res = await POST(api('POST', `/api/sites/${siteId}/publish`, { slug: `d6-${Math.random().toString(36).slice(2, 9)}` }), { params: Promise.resolve({ siteId }) })
    return { status: res.status, body: await res.json() as { status?: string; items?: { id: string; ok: boolean; blocking: boolean }[] } }
  }
  const saveDoc = async (s: Awaited<ReturnType<typeof readySite>>, change: (d: SiteDoc) => void) => {
    const site = (await s.rt.store.getEditorSite(s.siteId))!
    const d = loadSiteDoc(site.doc).doc
    change(d)
    const saved = await s.rt.store.saveDraft({ siteId: s.siteId, baseRev: site.rev, doc: d })
    expect(saved.ok).toBe(true)
  }
  it('a doc with a placeholder cannot publish', async () => {
    const s = await readySite()
    await saveDoc(s, (d) => { d.business.tagline = '[[Add your tagline]]' })
    const r = await publish(s.siteId)
    expect(r.status).toBe(422)
    expect(r.body.items!.find((i) => i.id === 'no_placeholders')!.ok).toBe(false)
  })
  it('a doc with an empty section showing cannot publish', async () => {
    const s = await readySite()
    await saveDoc(s, (d) => { d.pages.flatMap((p) => p.sections).find((x) => x.type === 'testimonials')!.hidden = false })
    const r = await publish(s.siteId)
    expect(r.status).toBe(422)
    expect(r.body.items!.find((i) => i.id === 'sections_filled')!.ok).toBe(false)
  })
  describe('grandfathering: sites published before D6 went live', () => {
    const showEmptyReviews = (d: SiteDoc) => { d.pages.flatMap((p) => p.sections).find((x) => x.type === 'testimonials')!.hidden = false }
    it('a site first published before the cutoff gets "empty section showing" as a warning and still publishes', async () => {
      const s = await readySite()
      expect((await publish(s.siteId)).status).toBe(200) // its first publish, under the old rules
      vi.stubEnv('DESIGN_CHECK_SINCE', new Date(Date.now() + 60_000).toISOString()) // D6 goes live after that
      try {
        await saveDoc(s, showEmptyReviews)
        const r = await publish(s.siteId)
        expect(r.status).toBe(200)
        expect(r.body.status).toBe('live') // the empty section showing was only a warning
      } finally { vi.stubEnv('DESIGN_CHECK_SINCE', '') }
    })
    it('a site that has never been published is still blocked, whatever the cutoff', async () => {
      vi.stubEnv('DESIGN_CHECK_SINCE', new Date(Date.now() + 60_000).toISOString())
      try {
        const s = await readySite()
        await saveDoc(s, showEmptyReviews)
        const r = await publish(s.siteId)
        expect(r.status).toBe(422)
        expect(r.body.items!.find((i) => i.id === 'sections_filled')).toMatchObject({ ok: false, blocking: true })
      } finally { vi.stubEnv('DESIGN_CHECK_SINCE', '') }
    })
    it('a site first published after the cutoff is blocked like any new site', async () => {
      vi.stubEnv('DESIGN_CHECK_SINCE', new Date(Date.now() - 60_000).toISOString())
      try {
        const s = await readySite()
        expect((await publish(s.siteId)).status).toBe(200)
        await saveDoc(s, showEmptyReviews)
        const r = await publish(s.siteId)
        expect(r.status).toBe(422)
        expect(r.body.items!.find((i) => i.id === 'sections_filled')).toMatchObject({ ok: false, blocking: true })
      } finally { vi.stubEnv('DESIGN_CHECK_SINCE', '') }
    })
    it('the check itself: grandfathered makes it a warning, nothing else changes', () => {
      const d = filledDoc(); showEmptyReviews(d)
      const ctx = { allowedAssetIds: new Set([...samples, OWN]), sampleIds: samples }
      expect(check(d, 'sections_filled', { ...ctx, grandfathered: true })).toMatchObject({ ok: false, blocking: false })
      expect(check(d, 'sections_filled', ctx)).toMatchObject({ ok: false, blocking: true })
      d.business.tagline = '[[Add your tagline]]'
      expect(check(d, 'no_placeholders', { ...ctx, grandfathered: true })).toMatchObject({ ok: false, blocking: true })
    })
  })
  it('with only warnings left, the site publishes', async () => {
    const s = await readySite()
    const r = await publish(s.siteId)
    expect(r.status).toBe(200)
    expect(r.body.status).toBe('live')
  })
})

describe('new drafts hide empty sections; filling one shows it', () => {
  it('a fresh kit draft starts with nothing empty showing; existing docs are not touched by loading', () => {
    for (const kit of ['food-truck', 'restaurant', 'service', 'tree-lawn'] as const) {
      const k = kitDefinition(kit)!
      const raw = buildKitDraft(k, { name: 'Acme Co' }, brandFor(k, { colors: null }))
      expect(emptyVisibleSections(loadSiteDoc(raw).doc).length, kit).toBeGreaterThan(0) // before: empty slots showing
      expect(emptyVisibleSections(hideEmptySections(loadSiteDoc(raw).doc)), kit).toEqual([])
    }
  })
  it('adding a review to the hidden reviews section shows it; undo hides it again; an explicit hide wins', () => {
    const d = filledDoc()
    const page = d.pages.find((p) => p.sections.some((s) => s.type === 'testimonials'))!
    const reviews = page.sections.find((s) => s.type === 'testimonials')!
    expect(reviews.hidden).toBe(true)
    const ctx = { allowedAssetIds: new Set<string>() }
    const add = { op: 'update_field', pageId: page.id, sectionId: reviews.id, path: '/items', value: [{ quote: 'Best tacos on the block.', name: 'Ana' }] }
    const r = applyOps(d, [add], ctx, { owner: true })
    if (!r.ok) throw new Error(r.error)
    const shown = r.doc.pages.find((p) => p.id === page.id)!.sections.find((s) => s.id === reviews.id)!
    expect(shown.hidden).toBe(false)
    const back = applyOps(r.doc, r.inverse, ctx, { internal: true })
    if (!back.ok) throw new Error(back.error)
    expect(back.doc.pages.find((p) => p.id === page.id)!.sections.find((s) => s.id === reviews.id)!.hidden).toBe(true)
    const keepHidden = applyOps(d, [add, { op: 'set_section_hidden', pageId: page.id, sectionId: reviews.id, hidden: true }], ctx, { owner: true })
    if (!keepHidden.ok) throw new Error(keepHidden.error)
    expect(keepHidden.doc.pages.find((p) => p.id === page.id)!.sections.find((s) => s.id === reviews.id)!.hidden).toBe(true)
  })
})
