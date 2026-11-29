import 'server-only'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { serverEnv } from './env'
import type { Runtime } from './runtime'
import { studioOrigin } from './settings'
import { hashShareToken, newShareToken } from './share'

/**
 * Design D6: the operator-only Lighthouse + axe run, before a first publish, on the version waiting
 * for review. Never on a published page.
 *
 * 1. An operator presses "Run Lighthouse and axe" on /ops/reviews.
 * 2. We make a one-day share link for that version (the job can open the preview, nothing else),
 *    store a one-time nonce (as a sha256) on the review, and start ONE GitHub Actions workflow
 *    (.github/workflows/ops-quality.yml, on main) with the preview address and the nonce.
 * 3. The job runs Lighthouse and axe on the preview and posts the results to
 *    /api/ops/quality-callback, signed with OPS_QUALITY_CALLBACK_SECRET (HMAC-SHA256 over
 *    "<timestamp>.<body>"). We check the signature, the time and the nonce, store the results on the
 *    review, and revoke the share link.
 *
 * Switched off until both secrets exist: OPS_QUALITY_DISPATCH_TOKEN (starts the workflow) and
 * OPS_QUALITY_CALLBACK_SECRET (signs results). Off, the review shows "not run" and nothing blocks.
 */
export const QUALITY_WORKFLOW = { repo: 'cken1977-create/yakinistudio', file: 'ops-quality.yml', ref: 'main' } as const
export const CALLBACK_PATH = '/api/ops/quality-callback'
const MAX_SKEW_MS = 10 * 60_000

export function qualityConfig(): { token: string; secret: string } | null {
  const token = serverEnv('OPS_QUALITY_DISPATCH_TOKEN')
  const secret = serverEnv('OPS_QUALITY_CALLBACK_SECRET')
  return token && secret && secret.length >= 32 ? { token, secret } : null
}

const score = z.number().min(0).max(1).nullable()
export const QualityResults = z.object({
  lighthouse: z.object({
    performance: score, accessibility: score, bestPractices: score, seo: score,
    lcpMs: z.number().min(0).max(600_000).nullable(), cls: z.number().min(0).max(100).nullable(), tbtMs: z.number().min(0).max(600_000).nullable(),
  }).strict(),
  axe: z.object({
    violations: z.array(z.object({
      id: z.string().regex(/^[a-z0-9-]{1,80}$/),
      impact: z.enum(['minor', 'moderate', 'serious', 'critical']).nullable(),
      nodes: z.number().int().min(0).max(10_000),
      help: z.string().max(200),
    }).strict()).max(100),
  }).strict(),
  formFactor: z.enum(['mobile', 'desktop']),
  ranAt: z.iso.datetime(),
}).strict()
export type QualityResults = z.infer<typeof QualityResults>

export const CallbackBody = z.object({
  reviewId: z.uuid(),
  nonce: z.string().regex(/^[0-9a-f]{64}$/),
  ok: z.boolean(),
  results: QualityResults.nullable(),
  error: z.string().max(200).optional(),
}).strict()

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

/** Test mode only: dispatches recorded instead of sent (never on Vercel; see runtime.ts). */
export const testDispatches: { reviewId: string; previewUrl: string; nonce: string }[] = []

export type StartOutcome = 'started' | 'off' | 'not_found' | 'not_pending' | 'busy' | 'failed'

export async function startQualityRun(rt: Runtime, operatorUserId: string, reviewId: string, dispatch: typeof fetch = fetch): Promise<StartOutcome> {
  const cfg = qualityConfig()
  if (!cfg) return 'off'
  const review = await rt.store.getReview(reviewId)
  if (!review) return 'not_found'
  if (review.status !== 'pending') return 'not_pending'
  const token = newShareToken()
  let linkId: string
  try {
    linkId = await rt.store.createShareLink({ siteId: review.siteId, versionId: review.versionId, tokenHash: hashShareToken(token, rt.draftPepper), userId: operatorUserId, days: 1, maxActive: 50 })
  } catch (e) { Sentry.captureException(e, { tags: { area: 'quality-run' } }); return 'failed' }
  const nonce = randomBytes(32).toString('hex')
  const revoke = () => rt.store.revokeShareLink({ siteId: review.siteId, linkId, userId: operatorUserId, actorKind: 'operator' }).catch(() => false)
  if (!(await rt.store.startQualityRun({ reviewId, nonceHash: sha(nonce), shareLinkId: linkId, userId: operatorUserId }))) { await revoke(); return 'busy' }
  const previewUrl = `${studioOrigin()}/p/${review.siteId}?s=${token}`
  if (rt.testMode) { testDispatches.push({ reviewId, previewUrl, nonce }); return 'started' }
  try {
    const res = await dispatch(`https://api.github.com/repos/${QUALITY_WORKFLOW.repo}/actions/workflows/${QUALITY_WORKFLOW.file}/dispatches`, {
      method: 'POST',
      headers: { authorization: `Bearer ${cfg.token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json', 'user-agent': 'yakini-studio' },
      body: JSON.stringify({ ref: QUALITY_WORKFLOW.ref, inputs: { review_id: reviewId, preview_url: previewUrl, nonce } }),
      signal: AbortSignal.timeout(10_000),
    })
    if (res.status !== 204) throw new Error(`workflow dispatch answered ${res.status}`)
    return 'started'
  } catch (e) {
    Sentry.captureException(e, { tags: { area: 'quality-run' } })
    await rt.store.finishQualityRun({ reviewId, nonceHash: sha(nonce), ok: false, results: null })
    await revoke()
    return 'failed'
  }
}

/** Constant-time check of the job's signature over "<timestamp>.<raw body>", within ten minutes. */
export function verifySignature(raw: string, timestamp: string | null, signature: string | null, secret: string, now = Date.now()): boolean {
  if (!timestamp || !signature || !/^\d{10,13}$/.test(timestamp)) return false
  const ts = Number(timestamp.length === 10 ? Number(timestamp) * 1000 : timestamp)
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_SKEW_MS) return false
  const m = /^sha256=([0-9a-f]{64})$/.exec(signature)
  if (!m) return false
  const want = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest()
  const got = Buffer.from(m[1], 'hex')
  return got.length === want.length && timingSafeEqual(got, want)
}

export type FinishOutcome = 'stored' | 'off' | 'bad_signature' | 'bad_input' | 'unknown_run'

export async function finishQualityRun(rt: Runtime, raw: string, headers: Headers): Promise<FinishOutcome> {
  const cfg = qualityConfig()
  if (!cfg) return 'off'
  if (!verifySignature(raw, headers.get('x-yakini-timestamp'), headers.get('x-yakini-signature'), cfg.secret)) return 'bad_signature'
  let body: z.infer<typeof CallbackBody>
  try { body = CallbackBody.parse(JSON.parse(raw)) } catch { return 'bad_input' }
  if (body.ok && !body.results) return 'bad_input'
  const done = await rt.store.finishQualityRun({ reviewId: body.reviewId, nonceHash: sha(body.nonce), ok: body.ok, results: body.ok ? body.results : null })
  if (!done) return 'unknown_run'
  if (done.shareLinkId && done.requestedBy) {
    await rt.store.revokeShareLink({ siteId: done.siteId, linkId: done.shareLinkId, userId: done.requestedBy, actorKind: 'operator' }).catch((e) => Sentry.captureException(e, { tags: { area: 'quality-run' } }))
  }
  return 'stored'
}
