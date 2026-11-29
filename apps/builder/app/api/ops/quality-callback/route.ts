import { finishQualityRun } from '@/lib/server/quality-run'
import { getRuntime } from '@/lib/server/runtime'

/**
 * POST /api/ops/quality-callback (design D6): the GitHub Actions job posts Lighthouse + axe results
 * here, signed with OPS_QUALITY_CALLBACK_SECRET. No session: the signature, a ten-minute clock and a
 * one-time nonce bound to the review decide. Answers carry no detail. Off until configured.
 */
export const dynamic = 'force-dynamic'
const MAX_BYTES = 64 * 1024

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > MAX_BYTES) return new Response(null, { status: 413 })
  const raw = await request.text()
  if (raw.length > MAX_BYTES) return new Response(null, { status: 413 })
  let rt
  try { rt = getRuntime() } catch { return new Response(null, { status: 503 }) }
  const out = await finishQualityRun(rt, raw, request.headers)
  const status = out === 'stored' ? 204 : out === 'off' ? 404 : out === 'bad_signature' ? 401 : out === 'bad_input' ? 400 : 409
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}
