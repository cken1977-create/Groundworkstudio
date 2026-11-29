#!/usr/bin/env node
/**
 * Design D6: the operator-only Lighthouse + axe run. Started ONLY by .github/workflows/ops-quality.yml
 * (workflow_dispatch from /ops/reviews), never on deploy, never on a published page.
 *
 * Reads PREVIEW_URL (the studio's /p/<site>?s=<one-day share token>), REVIEW_ID, NONCE,
 * CALLBACK_SECRET and STUDIO_ORIGIN from the environment; runs Lighthouse (phone, throttled, as in
 * the design job) and axe (390 px) on the preview; posts the results to
 * <STUDIO_ORIGIN>/api/ops/quality-callback, signed with HMAC-SHA256 over "<timestamp>.<body>".
 * The target must be the studio's own preview; anything else is refused before any request.
 */
import { createHmac } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The preview must be this studio's own /p page with a share token, and nothing else. */
export function validateTarget(previewUrl, studioOrigin, reviewId, nonce) {
  const studio = new URL(studioOrigin)
  if (studio.protocol !== 'https:' || studio.pathname !== '/' || studio.search || studio.username) return false
  let u
  try { u = new URL(previewUrl) } catch { return false }
  if (u.origin !== studio.origin || u.username || u.password || u.hash) return false
  if (!/^\/p\/[0-9a-f-]{36}$/.test(u.pathname) || !UUID.test(u.pathname.slice(3))) return false
  if ([...u.searchParams.keys()].join(',') !== 's' || !/^[A-Za-z0-9_-]{43}$/.test(u.searchParams.get('s') ?? '')) return false
  return UUID.test(reviewId) && /^[0-9a-f]{64}$/.test(nonce)
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const score = (v) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : null)

/** The stored shape (lib/server/quality-run.ts QualityResults): scores, three timings, axe problems. */
export function toResults(lhr, axe, now = new Date()) {
  const c = lhr?.categories ?? {}
  const a = lhr?.audits ?? {}
  return {
    lighthouse: {
      performance: score(c.performance?.score), accessibility: score(c.accessibility?.score),
      bestPractices: score(c['best-practices']?.score), seo: score(c.seo?.score),
      lcpMs: num(a['largest-contentful-paint']?.numericValue), cls: num(a['cumulative-layout-shift']?.numericValue), tbtMs: num(a['total-blocking-time']?.numericValue),
    },
    axe: {
      violations: (axe?.violations ?? []).slice(0, 100).map((v) => ({
        id: String(v.id).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'unknown',
        impact: ['minor', 'moderate', 'serious', 'critical'].includes(v.impact) ? v.impact : null,
        nodes: Math.min(10_000, Array.isArray(v.nodes) ? v.nodes.length : 0),
        help: String(v.help ?? '').slice(0, 200),
      })),
    },
    formFactor: 'mobile',
    ranAt: now.toISOString(),
  }
}

export function signed(body, secret, ts = Date.now()) {
  const raw = JSON.stringify(body)
  const timestamp = String(ts)
  return { raw, headers: { 'content-type': 'application/json', 'x-yakini-timestamp': timestamp, 'x-yakini-signature': `sha256=${createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex')}` } }
}

async function run() {
  const { PREVIEW_URL, REVIEW_ID, NONCE, CALLBACK_SECRET, STUDIO_ORIGIN, CHROME_PATH } = process.env
  if (!CALLBACK_SECRET || CALLBACK_SECRET.length < 32) throw new Error('OPS_QUALITY_CALLBACK_SECRET is not set')
  if (!validateTarget(PREVIEW_URL ?? '', STUDIO_ORIGIN ?? '', REVIEW_ID ?? '', NONCE ?? '')) throw new Error('refusing: the target is not this studio’s preview')
  const callback = `${new URL(STUDIO_ORIGIN).origin}/api/ops/quality-callback`
  const post = async (body) => {
    const s = signed(body, CALLBACK_SECRET)
    const res = await fetch(callback, { method: 'POST', headers: s.headers, body: s.raw, signal: AbortSignal.timeout(20_000) })
    console.log(`results posted: ${res.status}`)
    if (res.status !== 204) process.exitCode = 1
  }
  try {
    const { default: lighthouse } = await import('lighthouse')
    const chromeLauncher = await import('chrome-launcher')
    const chrome = await chromeLauncher.launch({ chromePath: CHROME_PATH, chromeFlags: ['--headless=new', '--no-sandbox'] })
    let lhr
    try {
      const r = await lighthouse(PREVIEW_URL, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] })
      lhr = r?.lhr
    } finally { await chrome.kill() }
    const { chromium } = await import('playwright')
    const { default: AxeBuilder } = await import('@axe-core/playwright')
    const browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH } : {})
    let axe
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
      await page.goto(PREVIEW_URL, { waitUntil: 'load' })
      axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    } finally { await browser.close() }
    await post({ reviewId: REVIEW_ID, nonce: NONCE, ok: true, results: toResults(lhr, axe) })
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'run failed')
    await post({ reviewId: REVIEW_ID, nonce: NONCE, ok: false, results: null, error: 'The run did not finish.' })
    process.exitCode = 1
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  run().catch((e) => { console.error(e instanceof Error ? e.message : 'failed'); process.exitCode = 1 })
}
