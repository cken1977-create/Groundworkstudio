import { backTo } from '@/lib/server/form-redirect'
import { withEditor } from '@/lib/server/editor'
import { siteMember } from '@/lib/server/publish'
import { exportDownload } from '@/lib/server/site-export'

/**
 * GET /api/sites/[siteId]/exports/[exportId]: the Download link (Phase 6). Signed-in owners and
 * operators only; every click is audited. Sends the browser to a freshly signed storage link that
 * ends no later than the download's 24 hours (test mode sends the file itself).
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const NO_STORE = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' }

export async function GET(_request: Request, { params }: { params: Promise<{ siteId: string; exportId: string }> }): Promise<Response> {
  const { siteId, exportId } = await params
  return withEditor(async (rt) => {
    if (!UUID.test(exportId)) return new Response('Not found', { status: 404 })
    const m = await siteMember(rt, siteId)
    if (!m) return new Response('Not found', { status: 404 })
    const r = await exportDownload(rt, m, exportId.toLowerCase())
    if (typeof r === 'string') return backTo(`/sites/${siteId}/download`, r)
    if ('url' in r) return new Response(null, { status: 303, headers: { location: r.url, ...NO_STORE } })
    return new Response(new Uint8Array(r.file), {
      status: 200,
      headers: {
        'content-type': 'application/zip', 'content-disposition': `attachment; filename="${r.filename.replace(/[^A-Za-z0-9._-]/g, '')}"`,
        'x-content-type-options': 'nosniff', ...NO_STORE,
      },
    })
  })
}
