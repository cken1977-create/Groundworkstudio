import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { styleIssues } from '@yakini/ai'
import { BUILDER_KITS, offeredSamples } from '@yakini/kits'
import { loadSiteDoc } from '@yakini/site-schema'
import { createDraft } from '@/lib/pipeline/draft'
import { generateContent, type GenerateChat } from '@/lib/pipeline/generate'
import { mockFetchDeps } from '@/lib/pipeline/test-mode'
import type { Runtime } from '@/lib/server/runtime'
import { createMemoryStore } from '@/lib/server/store'

/**
 * Design D6 in the generate loop: a style breach goes back to the writer for a retry; if it still
 * breaks the rules after every retry, only the offending fields fall back to the kit's own copy,
 * and that is logged (kinds and places, never the words).
 */
const sentry = vi.hoisted(() => ({ captureMessage: vi.fn(), captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => sentry)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))
vi.mock('next/server', () => ({ after: () => {} }))

const kit = BUILDER_KITS.restaurant!
const NAME = 'Casa Test'
type Content = ReturnType<typeof kit.template>

/** A fake writer: returns the kit template, changed by `edit` on each call. */
function writer(edit: (c: Content, call: number) => void): { chat: GenerateChat; calls: { n: number; lastRetry: string } } {
  const calls = { n: 0, lastRetry: '' }
  const chat: GenerateChat = async (opts) => {
    calls.n++
    const tool = [...opts.messages].reverse().find((m) => m.role === 'tool')
    calls.lastRetry = String(tool?.content ?? '')
    const c = structuredClone(kit.template({ name: NAME }))
    edit(c, calls.n)
    return { content: null, toolCalls: [{ id: `c${calls.n}`, name: 'submit_site', arguments: c }], usage: { inputTokens: 10, outputTokens: 10 }, model: 'fake', latencyMs: 1 }
  }
  return { chat, calls }
}
const homeHero = (c: Content) => c.pages.find((p) => p.slug === '')!.sections.find((s) => s.type === 'hero')!.props as { headline: string; subhead?: string; primaryCta?: { label: string } }
const about = (c: Content) => c.pages.find((p) => p.slug === 'about')!.sections.find((s) => s.type === 'about')!.props as { heading: string }

const run = (chat: GenerateChat) => generateContent({
  kit, chat, deadline: Date.now() + 600_000, minAttemptMs: 0,
  input: { businessFacts: { name: NAME, kitId: kit.id }, hostname: null, siteText: '', images: [] },
  sanitize: { businessName: NAME, ownHosts: [], allowedAssetIds: new Set(offeredSamples(kit).map((s) => s.assetId)) },
})

describe('style breaches are retried', () => {
  it('a filler headline is sent back with the reason, and the clean retry is used as written', async () => {
    const { chat, calls } = writer((c, n) => {
      homeHero(c).headline = n === 1 ? 'Welcome to Casa Test' : 'Handmade pasta on Main Street'
      homeHero(c).subhead = 'Our own words stay.'
    })
    const r = await run(chat)
    expect(r.outcome).toBe('ok')
    expect(r.attempts).toBe(2)
    expect(calls.lastRetry).toMatch(/welcome to/)
    expect(r.styleFallbacks).toBeUndefined()
    expect(homeHero(r.content!).headline).toBe('Handmade pasta on Main Street')
  })
})

describe('after every retry: field-level fallback to the kit copy', () => {
  it('keeps the writer’s other words; only the broken fields take the kit’s copy', async () => {
    const { chat } = writer((c) => {
      homeHero(c).headline = 'Casa Test'
      homeHero(c).subhead = 'Wood-fired chicken and handmade pasta, written by the writer.'
      homeHero(c).primaryCta!.label = 'Menu'
      about(c).heading = 'Look no further'
    })
    const r = await run(chat)
    expect(r.outcome).toBe('ok')
    expect(r.attempts).toBe(3)
    const t = kit.template({ name: NAME })
    expect(homeHero(r.content!).headline).toBe(homeHero(t).headline)
    expect(homeHero(r.content!).primaryCta!.label).toBe(homeHero(t).primaryCta!.label)
    expect(about(r.content!).heading).toBe(about(t).heading)
    expect(homeHero(r.content!).subhead).toBe('Wood-fired chicken and handmade pasta, written by the writer.')
    expect(styleIssues(r.content!)).toEqual([])
    expect(r.styleFallbacks!.map((f) => f.kind).sort()).toEqual(['cta', 'filler', 'headline'])
    expect(r.styleFallbacks!.every((f) => !/Casa|Menu|Look no further/.test(f.where))).toBe(true)
  })
})

describe('the fallback is logged', () => {
  it('a new draft logs kinds and places of fallen-back fields, never the words', async () => {
    sentry.captureMessage.mockClear()
    const { chat } = writer((c) => { homeHero(c).headline = 'Welcome to our place' })
    const store = createMemoryStore()
    const rt: Runtime = { testMode: true, store, fetchDeps: mockFetchDeps(join(__dirname, '..', '..', '..', '..', 'packages', 'ai', 'evals', 'sites')), chat, draftPepper: 'p'.repeat(26), ipPepper: 'p'.repeat(26), demoOrigin: 'https://yakini.digital' }
    const r = await createDraft({ source: 'prompt', businessName: NAME, kitId: 'restaurant' }, rt)
    expect(r.kind).toBe('created')
    const doc = loadSiteDoc((await store.getDraft((r as { siteId: string }).siteId))!.doc).doc
    expect(styleIssues(doc)).toEqual([])
    const call = sentry.captureMessage.mock.calls.find((c) => c[0] === 'copy style fallback')
    expect(call).toBeTruthy()
    const extra = (call![1] as { extra: { count: number; fields: string[] } }).extra
    expect(extra.count).toBe(1)
    expect(extra.fields).toEqual(['filler: home hero headline'])
    expect(JSON.stringify(call)).not.toMatch(/Welcome to our place/)
  })
})
