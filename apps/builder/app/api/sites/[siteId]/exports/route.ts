import { withEditor } from '@/lib/server/editor'
import { backTo } from '@/lib/server/form-redirect'
import { siteMember } from '@/lib/server/publish'
import { originAllowed, requestOrigin } from '@/lib/server/request'
import { makeSiteExport } from '@/lib/server/site-export'

/**
 * POST /api/sites/[siteId]/exports: "Make my download" (Phase 6). Owners and operators only; the
 * plan decides what is inside (lib/server/site-export.ts). Works without JavaScript.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params
  return withEditor(async (rt) => {
    if (!originAllowed(request.headers, [requestOrigin(request.url)])) return new Response('Forbidden', { status: 403 })
    const m = await siteMember(rt, siteId)
    if (!m) return new Response('Not found', { status: 404 })
    return backTo(`/sites/${siteId}/download`, await makeSiteExport(rt, m))
  })
}
