import { createHmac } from 'node:crypto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Quality } from '@/components/ops-quality'
import { hashShareToken } from '@/lib/server/share'
import { api, jar, readySite } from './browser'

/**
 * Design D6: the operator-only Lighthouse + axe run. Off until both settings exist; then an
 * operator starts it on a review, the job opens only that version's preview (a one-day share link),
 * and the signed results land on the review, which the ops page shows.
 */
vi.mock('next/headers', async () => (await import('./browser')).headersMock)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))
const SECRET = 'c'.repeat(48)
beforeAll(() => { vi.stubEnv('OPERATOR_EMAIL', 'ops@yakini.example'); vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '') })
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => jar.clear())
afterEach(() => { vi.stubEnv('OPS_QUALITY_DISPATCH_TOKEN', ''); vi.stubEnv('OPS_QUALITY_CALLBACK_SECRET', '') })
const on = () => { vi.stubEnv('OPS_QUALITY_DISPATCH_TOKEN', 'github_pat_test'); vi.stubEnv('OPS_QUALITY_CALLBACK_SECRET', SECRET) }

async function review() {
  const s = await readySite()
  const { reviewId } = await s.rt.store.requestReview({ siteId: s.siteId, doc: s.doc, sha: 'x'.repeat(64), userId: s.userId, trigger: 'risk_check', flags: [] })
  const { testUserId } = await import('@/lib/server/auth')
  const opId = testUserId('ops-quality@yakini.example')
  return { ...s, reviewId, opId }
}
const RESULTS = {
  lighthouse: { performance: 0.98, accessibility: 1, bestPractices: 1, seo: 1, lcpMs: 1830, cls: 0.001, tbtMs: 0 },
  axe: { violations: [{ id: 'color-contrast', impact: 'serious', nodes: 2, help: 'Elements must meet minimum color contrast ratio thresholds' }] },
  formFactor: 'mobile', ranAt: new Date().toISOString(),
}
function signedRequest(body: unknown, opts: { secret?: string; ts?: number } = {}) {
  const raw = JSON.stringify(body)
  const ts = String(opts.ts ?? Date.now())
  const sig = createHmac('sha256', opts.secret ?? SECRET).update(`${ts}.${raw}`).digest('hex')
  return new Request('https://studio.yakini.digital/api/ops/quality-callback', { method: 'POST', headers: { 'content-type': 'application/json', 'x-yakini-timestamp': ts, 'x-yakini-signature': `sha256=${sig}` }, body: raw })
}
const callback = async (req: Request) => (await import('@/app/api/ops/quality-callback/route')).POST(req)

describe('switched off until both settings exist', () => {
  it('starting does nothing and the review shows "not run"; the callback is not there', async () => {
    const { startQualityRun } = await import('@/lib/server/quality-run')
    const r = await review()
    expect(await startQualityRun(r.rt, r.opId, r.reviewId)).toBe('off')
    expect((await r.rt.store.getReview(r.reviewId))!.quality.status).toBe('not_run')
    vi.stubEnv('OPS_QUALITY_DISPATCH_TOKEN', 'github_pat_test') // one of two is still off
    expect(await startQualityRun(r.rt, r.opId, r.reviewId)).toBe('off')
    expect((await callback(signedRequest({}))).status).toBe(404)
    const html = renderToStaticMarkup(<Quality reviewId={r.reviewId} q={(await r.rt.store.getReview(r.reviewId))!.quality} enabled={false} />)
    expect(html).toContain('Not run.')
    expect(html).toContain('Switched off until its two settings are added. It never blocks a decision.')
    expect(html).not.toContain('<form')
  })
})

describe('a run, end to end (test mode records the dispatch instead of sending it)', () => {
  it('starts with a one-day link to exactly that version, stores signed results once, revokes the link, and the page shows them', async () => {
    on()
    const { startQualityRun, testDispatches } = await import('@/lib/server/quality-run')
    const { validateTarget } = await import('../../scripts/ops-quality-run.mjs')
    const { previewAccess } = await import('@/lib/server/share')
    const r = await review()
    expect(await startQualityRun(r.rt, r.opId, r.reviewId)).toBe('started')
    expect(await startQualityRun(r.rt, r.opId, r.reviewId)).toBe('busy')
    const d = testDispatches.at(-1)!
    expect(d.reviewId).toBe(r.reviewId)
    const url = new URL(d.previewUrl)
    expect(url.pathname).toBe(`/p/${r.siteId}`)
    expect(validateTarget(d.previewUrl, url.origin, d.reviewId, d.nonce)).toBe(true)
    // The link opens only the version under review.
    const token = url.searchParams.get('s')!
    const access = await previewAccess(r.rt, r.siteId, token, null)
    expect(access!.versionId).toBe((await r.rt.store.getReview(r.reviewId))!.versionId)
    expect((await r.rt.store.getReview(r.reviewId))!.quality.status).toBe('running')

    // A wrong signature, an old clock and a wrong nonce are all refused.
    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: d.nonce, ok: true, results: RESULTS }, { secret: 'x'.repeat(48) }))).status).toBe(401)
    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: d.nonce, ok: true, results: RESULTS }, { ts: Date.now() - 11 * 60_000 }))).status).toBe(401)
    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: 'f'.repeat(64), ok: true, results: RESULTS }))).status).toBe(409)
    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: d.nonce, ok: true, results: { ...RESULTS, extra: 1 } }))).status).toBe(400)

    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: d.nonce, ok: true, results: RESULTS }))).status).toBe(204)
    // Only once: a replay finds no run waiting.
    expect((await callback(signedRequest({ reviewId: r.reviewId, nonce: d.nonce, ok: true, results: RESULTS }))).status).toBe(409)
    const q = (await r.rt.store.getReview(r.reviewId))!.quality
    expect(q.status).toBe('done')
    expect(q.results).toMatchObject({ lighthouse: { performance: 0.98, lcpMs: 1830 } })
    // The share link is revoked once the results are in.
    expect(await r.rt.store.useShareLink(hashShareToken(token, r.rt.draftPepper))).toBeNull()

    const html = renderToStaticMarkup(<Quality reviewId={r.reviewId} q={q} enabled />)
    expect(html).toContain('data-quality-status="done"')
    expect(html).toMatch(/Performance<\/dt><dd>98</)
    expect(html).toMatch(/Largest paint<\/dt><dd>1\.83 s</)
    expect(html).toContain('axe: 1 kind of problem.')
    expect(html).toContain('Run again')
  })
  it('the operator form route: operators only, same origin only', async () => {
    on()
    const r = await review()
    const { POST } = await import('@/app/api/ops/reviews/[id]/quality/route')
    const ctx = { params: Promise.resolve({ id: r.reviewId }) }
    expect((await POST(api('POST', `/api/ops/reviews/${r.reviewId}/quality`, {}), ctx)).status).toBe(404) // the owner is not an operator
    const cross = new Request(`https://studio.yakini.digital/api/ops/reviews/${r.reviewId}/quality`, { method: 'POST', headers: { origin: 'https://evil.example' } })
    expect((await POST(cross, ctx)).status).toBe(403)
  })
})

describe('the job script', () => {
  it('refuses any target but the studio’s own preview with a share token', async () => {
    const { validateTarget } = await import('../../scripts/ops-quality-run.mjs')
    const studio = 'https://studio.yakini.digital'
    const id = '11111111-2222-4333-8444-555555555555', nonce = 'a'.repeat(64), tok = 'A'.repeat(43)
    expect(validateTarget(`${studio}/p/${id}?s=${tok}`, studio, id, nonce)).toBe(true)
    for (const bad of [`https://evil.example/p/${id}?s=${tok}`, `${studio}/p/${id}`, `${studio}/p/${id}?s=${tok}&v=1`, `${studio}/sites/${id}?s=${tok}`, `${studio}/p/${id}?s=short`, `http://studio.yakini.digital/p/${id}?s=${tok}`]) {
      expect(validateTarget(bad, studio, id, nonce), bad).toBe(false)
    }
    expect(validateTarget(`${studio}/p/${id}?s=${tok}`, studio, 'not-a-uuid', nonce)).toBe(false)
  })
  it('turns Lighthouse and axe output into exactly the stored shape', async () => {
    const { toResults } = await import('../../scripts/ops-quality-run.mjs')
    const { QualityResults } = await import('@/lib/server/quality-run')
    const lhr = { categories: { performance: { score: 0.97 }, accessibility: { score: 1 }, 'best-practices': { score: 0.96 }, seo: { score: 1 } }, audits: { 'largest-contentful-paint': { numericValue: 1900 }, 'cumulative-layout-shift': { numericValue: 0 }, 'total-blocking-time': { numericValue: 12 } } }
    const axe = { violations: [{ id: 'image-alt', impact: 'critical', nodes: [{}, {}], help: 'Images must have alternative text' }] }
    const out = toResults(lhr, axe)
    expect(QualityResults.safeParse(out).success).toBe(true)
    expect(out.axe.violations[0]).toEqual({ id: 'image-alt', impact: 'critical', nodes: 2, help: 'Images must have alternative text' })
  })
})
