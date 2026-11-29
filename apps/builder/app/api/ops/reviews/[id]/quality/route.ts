import { operatorOf, opsRedirect } from '@/lib/server/ops'
import { startQualityRun } from '@/lib/server/quality-run'
import { originAllowed, requestOrigin } from '@/lib/server/request'
import { getRuntime } from '@/lib/server/runtime'

/**
 * POST /api/ops/reviews/[id]/quality (design D6): an operator starts Lighthouse + axe on the
 * version waiting for review (its preview, through a one-day share link). Operators only, same
 * origin only. Off until both settings exist; then it never blocks anything.
 */
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params
  if (!originAllowed(request.headers, [requestOrigin(request.url)])) return new Response('Forbidden', { status: 403 })
  const rt = getRuntime()
  const o = await operatorOf(rt)
  if (!o) return new Response('Not found', { status: 404 })
  if (!/^[0-9a-f-]{36}$/.test(id)) return opsRedirect('/ops/reviews', 'bad_input')
  const out = await startQualityRun(rt, o.user.id, id)
  const code = out === 'started' ? 'quality_started' : out === 'off' ? 'quality_off' : out === 'busy' ? 'quality_busy' : out === 'failed' ? 'failed' : 'no_change'
  return opsRedirect('/ops/reviews', code)
}
