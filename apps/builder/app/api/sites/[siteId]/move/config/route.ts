import { withEditor } from '@/lib/server/editor'
import { runtimeConfigFile } from '@/lib/server/handoff'
import { siteMember } from '@/lib/server/publish'
import { originAllowed, requestOrigin } from '@/lib/server/request'

/**
 * POST /api/sites/[siteId]/move/config: download the settings file for moving the site to the
 * client's own accounts. Setting names only, never values (R11). Operators only; audited.
 */
export const dynamic = 'force-dynamic'

export async function POST(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params
  return withEditor(async (rt) => {
    if (!originAllowed(request.headers, [requestOrigin(request.url)])) return new Response('Forbidden', { status: 403 })
    const m = await siteMember(rt, siteId)
    if (!m) return new Response('Not found', { status: 404 })
    const file = await runtimeConfigFile(rt, m)
    if (typeof file === 'string') return new Response('Forbidden', { status: 403 })
    return new Response(file.body, {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="${file.filename.replace(/[^A-Za-z0-9._-]/g, '')}"`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  })
}
