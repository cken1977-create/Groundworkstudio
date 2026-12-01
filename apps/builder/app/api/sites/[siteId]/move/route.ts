import { withEditor } from '@/lib/server/editor'
import { backTo } from '@/lib/server/form-redirect'
import { ALL_STEPS, type HandoffStep } from '@/lib/server/handoff-store'
import { setServing, setStep } from '@/lib/server/handoff'
import { siteMember } from '@/lib/server/publish'
import { originAllowed, readCappedForm, requestOrigin } from '@/lib/server/request'

/** POST /api/sites/[siteId]/move: tick a "Move to my accounts" step, or (operators) record which project serves the site. */
export const dynamic = 'force-dynamic'

const str = (v: FormDataEntryValue | null | undefined) => (typeof v === 'string' ? v : '')

export async function POST(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params
  const page = `/sites/${siteId}/move`
  return withEditor(async (rt) => {
    if (!originAllowed(request.headers, [requestOrigin(request.url)])) return new Response('Forbidden', { status: 403 })
    const m = await siteMember(rt, siteId)
    if (!m) return new Response('Not found', { status: 404 })
    const form = await readCappedForm(request, 2048)
    const action = form?.get('action')
    if (action === 'step') {
      const step = str(form?.get('step'))
      const done = str(form?.get('done'))
      if (!(ALL_STEPS as readonly string[]).includes(step) || !['1', '0'].includes(done)) return backTo(page, 'bad_input')
      return backTo(page, await setStep(rt, m, step as HandoffStep, done === '1'))
    }
    if (action === 'serve') {
      const mode = str(form?.get('served_by'))
      if (mode !== 'yakini' && mode !== 'client_account') return backTo(page, 'bad_input')
      return backTo(page, await setServing(rt, m, mode, { team: str(form?.get('team')), project: str(form?.get('project')), database: str(form?.get('database')) }))
    }
    return backTo(page, 'bad_input')
  })
}
