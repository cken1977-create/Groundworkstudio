import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { styleIssues } from '@yakini/ai'
import { BUILDER_KITS, offeredSamples } from '@yakini/kits'
import { loadSiteDoc } from '@yakini/site-schema'
import { createDraft } from '@/lib/pipeline/draft'
import { generateContent, type GenerateChat } from '@/lib/pipeline/generate'
import { stripInventedProof, proofSource } from '@/lib/pipeline/proof'
import { mockFetchDeps } from '@/lib/pipeline/test-mode'
import type { Runtime } from '@/lib/server/runtime'
import { createMemoryStore, createSupabaseStore } from '@/lib/server/store'

/**
 * After the D6 live drafts (2 of 3 fell back to the plain kit draft, with no record of why):
 * - only broken STRUCTURE costs the whole draft; a field that still breaks a copy rule after the
 *   retries takes kit copy (or a placeholder) in just that field, and the rest is the writer's;
 * - why a draft was turned down, and which fields fell back, are stored on the run: rule names and
 *   field paths only, never the copy;
 * - no invented proof: reviews, stats, menu tags and prices the owner did not give are removed.
 */
const sentry = vi.hoisted(() => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => sentry)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))
vi.mock('next/server', () => ({ after: () => {} }))

const kit = BUILDER_KITS.restaurant!
const NAME = 'Casa Test'
type Content = ReturnType<typeof kit.template>
const DESCRIPTION = 'Family trattoria with wood-fired pizza and handmade pasta.'

function writer(edit: (c: Content, call: number) => unknown): { chat: GenerateChat; calls: () => number } {
  let n = 0
  const chat: GenerateChat = async () => {
    n++
    const c = structuredClone(kit.template({ name: NAME }))
    const out = edit(c, n) ?? c
    return { content: null, toolCalls: [{ id: `c${n}`, name: 'submit_site', arguments: out }], usage: { inputTokens: 10, outputTokens: 10 }, model: 'fake', latencyMs: 1 }
  }
  return { chat, calls: () => n }
}
const section = (c: Content, page: string, type: string) => c.pages.find((p) => p.id === page)!.sections.find((s) => s.type === type)!
const props = <T,>(c: Content, page: string, type: string) => section(c, page, type).props as T
type Hero = { headline: string; subhead?: string }
type Services = { heading: string; items: { title: string; body: string }[] }

const run = (chat: GenerateChat, siteText = '') => generateContent({
  kit, chat, deadline: Date.now() + 600_000, minAttemptMs: 0,
  input: { businessFacts: { name: NAME, kitId: kit.id, description: DESCRIPTION }, hostname: null, siteText, images: [] },
  sanitize: { businessName: NAME, ownHosts: [], allowedAssetIds: new Set(offeredSamples(kit).map((s) => s.assetId)) },
})

describe('one failing field keeps the rest of the writer’s copy', () => {
  it('a field the style fix cannot clear (no kit copy there) gets a placeholder; the draft is the writer’s', async () => {
    const { chat, calls } = writer((c) => {
      props<Hero>(c, 'home', 'hero').headline = 'Wood-fired pizza on Elm Street'
      const svc = props<Services>(c, 'events', 'services')
      svc.items = [...svc.items, { title: 'Look no further', body: 'Look no further.' }]
    })
    const r = await run(chat)
    expect(calls()).toBe(3) // every retry was tried first
    expect(r.outcome).toBe('ok')
    const out = r.content as Content
    expect(props<Hero>(out, 'home', 'hero').headline).toBe('Wood-fired pizza on Elm Street')
    const added = props<Services>(out, 'events', 'services').items.at(-1)!
    expect(added.title).toBe('[[Add your own words here]]')
    expect(styleIssues(out)).toEqual([])
    expect(r.copyFallbacks!.map((f) => f.rule)).toContain('filler')
    expect(r.copyFallbacks!.some((f) => f.path.startsWith('events/'))).toBe(true)
  })
  it('stray accent marks and a banned word are fixed in place, not by dropping the draft', async () => {
    const { chat } = writer((c) => {
      props<Hero>(c, 'home', 'hero').headline = 'Handmade pasta, *every night*'
      props<Hero>(c, 'home', 'hero').subhead = 'Our *wood-fired* oven and handmade pasta.'
      props<{ heading: string }>(c, 'about', 'about').heading = 'Powered by Grok and good flour'
    })
    const r = await run(chat)
    expect(r.outcome).toBe('ok')
    const out = r.content as Content
    expect(props<Hero>(out, 'home', 'hero').headline).toBe('Handmade pasta, *every night*')
    expect(props<Hero>(out, 'home', 'hero').subhead).toBe('Our wood-fired oven and handmade pasta.')
    expect(props<{ heading: string }>(out, 'about', 'about').heading).not.toMatch(/grok|powered by/i)
    expect(r.copyFallbacks!.map((f) => `${f.rule} ${f.path}`).sort()).toEqual(['accent home/hero/subhead', 'copy_lint about/story/heading'])
  })
  it('broken structure on every attempt still falls back to the kit draft, with the reasons recorded', async () => {
    const { chat } = writer((c) => { c.pages = c.pages.slice(0, 2) })
    const r = await run(chat)
    expect(r.outcome).toBe('invalid')
    expect(r.rejectReasons.length).toBeGreaterThan(0)
    expect(new Set(r.rejectReasons.map((x) => x.rule))).toEqual(new Set(['schema']))
    expect(r.rejectReasons.every((x) => /^[\w.()]*$/.test(x.path))).toBe(true) // a field path, nothing else
    expect(r.rejectReasons.map((x) => x.attempt)).toContain(3)
  })
})

describe('no invented proof', () => {
  type Reviews = { items: { quote: string; name: string }[] }
  it('a review the owner did not give is removed; one from their own site stays', async () => {
    const own = 'Best carbonara in town, and they remember your name.'
    const { chat } = writer((c) => {
      props<Hero>(c, 'home', 'hero').headline = 'Wood-fired pizza on Elm Street'
      props<Reviews>(c, 'home', 'testimonials').items = [
        { quote: 'The pizza is incredible, five stars!', name: 'Happy diner' },
        { quote: own, name: 'Maria' },
      ]
      section(c, 'home', 'testimonials').hidden = false
    })
    const r = await run(chat, `Reviews from our guests: "${own}" - Maria`)
    expect(r.outcome).toBe('ok')
    expect(props<Reviews>(r.content as Content, 'home', 'testimonials').items).toEqual([{ quote: own, name: 'Maria' }])
    expect(r.copyFallbacks).toEqual([{ rule: 'invented_review', path: 'home/reviews/items/0' }])
  })
  it('menu tags and prices not in the details are removed; stats with made-up numbers too', () => {
    const c = structuredClone(kit.template({ name: NAME })) as Content
    const menu = props<{ categories: { name: string; items: { name: string; price?: string; tags?: string[] }[] }[] }>(c, 'menu', 'menu')
    menu.categories = [{ name: 'Pizza', items: [{ name: 'Diavola', price: '$18', tags: ['spicy', 'veg'] }, { name: 'Margherita', price: '[[Add price]]' }] }]
    const source = proofSource({ name: NAME, description: 'Our Diavola is spicy.' }, '')
    const out = stripInventedProof(c, source)
    const items = props<typeof menu>(out.content as Content, 'menu', 'menu').categories[0].items
    expect(items[0]).toEqual({ name: 'Diavola', tags: ['spicy'] }) // no price given, no "veg" said
    expect(items[1].price).toBe('[[Add price]]') // a placeholder asks the owner; it is not a claim
    expect(out.removed.map((x) => x.rule)).toEqual(['invented_item_detail', 'invented_item_detail'])
  })
  it('an emptied reviews section is stored hidden', async () => {
    const { chat } = writer((c) => {
      props<Hero>(c, 'home', 'hero').headline = 'Wood-fired pizza on Elm Street'
      props<Reviews>(c, 'home', 'testimonials').items = [{ quote: 'Life-changing lasagna.', name: 'A regular' }]
      section(c, 'home', 'testimonials').hidden = false
    })
    const store = createMemoryStore()
    const rt: Runtime = { testMode: true, store, fetchDeps: mockFetchDeps(join(__dirname, '..', '..', '..', '..', 'packages', 'ai', 'evals', 'sites')), chat, draftPepper: 'p'.repeat(26), ipPepper: 'p'.repeat(26), demoOrigin: 'https://yakini.digital' }
    const r = await createDraft({ source: 'prompt', businessName: NAME, kitId: 'restaurant', description: DESCRIPTION }, rt)
    const doc = loadSiteDoc((await store.getDraft((r as { siteId: string }).siteId))!.doc).doc
    const reviews = doc.pages.find((p) => p.slug === '')!.sections.find((s) => s.type === 'testimonials')!
    expect((reviews.props as Reviews).items).toEqual([])
    expect(reviews.hidden).toBe(true)
  })
})

describe('reasons are logged on the run, with no copy text', () => {
  it('a new draft stores reject reasons and field fallbacks as rule names and paths only', async () => {
    const SECRET_COPY = 'Welcome to our place'
    const { chat } = writer((c, n) => {
      props<Hero>(c, 'home', 'hero').headline = SECRET_COPY
      if (n === 1) c.pages = c.pages.slice(0, 2) // the first attempt has broken structure too
      return c
    })
    const store = createMemoryStore()
    const rt: Runtime = { testMode: true, store, fetchDeps: mockFetchDeps(join(__dirname, '..', '..', '..', '..', 'packages', 'ai', 'evals', 'sites')), chat, draftPepper: 'p'.repeat(26), ipPepper: 'p'.repeat(26), demoOrigin: 'https://yakini.digital' }
    const r = await createDraft({ source: 'prompt', businessName: NAME, kitId: 'restaurant' }, rt)
    expect(r.kind).toBe('created')
    const run1 = store._state.runs.find((x) => x.kind === 'generate')!
    expect(run1.outcome).toBe('ok')
    expect(run1.rejectReasons!.map((x) => x.rule)).toEqual(expect.arrayContaining(['schema', 'filler']))
    expect(run1.copyFallbacks).toEqual([{ rule: 'filler', path: 'home/hero/headline' }])
    const logged = JSON.stringify({ reasons: run1.rejectReasons, fallbacks: run1.copyFallbacks })
    expect(logged).not.toContain(SECRET_COPY)
    expect(logged).not.toMatch(/welcome|casa test/i)
    for (const x of [...run1.rejectReasons!, ...run1.copyFallbacks!]) expect(Object.keys(x).sort()).toEqual(expect.arrayContaining(['path', 'rule']))
  })
  it('until the migration is applied, the run is still stored without the reason columns', async () => {
    const inserts: Record<string, unknown>[] = []
    const db = { from: () => ({ insert: async (row: Record<string, unknown>) => { inserts.push(row); return { error: 'reject_reasons' in row ? { code: 'PGRST204', message: "Could not find the 'reject_reasons' column of 'ai_runs'" } : null } } }) }
    const store = createSupabaseStore(db as never)
    await store.logAiRun({ tenantId: null, siteId: null, kind: 'generate', model: 'm', promptVersion: 'gen-1.2', inputTokens: 1, outputTokens: 1, latencyMs: 1, outcome: 'fallback', toolCalls: 3, rejectReasons: [{ rule: 'schema', path: 'pages', attempt: 1 }], copyFallbacks: [] })
    expect(inserts).toHaveLength(2)
    expect('reject_reasons' in inserts[1]).toBe(false)
    expect(inserts[1].input_tokens).toBe(1) // the spend cap still sees it
  })
})
