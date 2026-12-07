import type { SupabaseClient } from '@supabase/supabase-js'
import { todayInMountain } from '@/lib/format/datetime'
import { withRoster } from '@/lib/participants/roster'
import { loadFormQueue, type FormQueueRow } from '@/lib/housing-forms/load'
import { formByKey } from '@/lib/housing-forms/registry'
import type { AssistanceKind } from '@/lib/housing-forms/checklist'
import {
  OPEN_INTAKE_STATUSES, STALE_INTAKE_DAYS, actorLabel, activityPhrase, missingChecklistLines, mountainWeekStart,
  type CountyCounts, type LiveCount,
} from './home'
import type { ActivityRow, DashLink } from '@/components/admin/dashboard/OperationsHome'

export type DashboardData = {
  activeClients: LiveCount
  newIntakes: LiveCount
  drafts: LiveCount
  awaitingSignature: LiveCount
  counties: CountyCounts
  draftLinks: DashLink[]
  unsigned: DashLink[] | 'soon'
  missingFile: DashLink[] | 'soon'
  staleIntakes: DashLink[] | 'soon'
  activity: { kind: 'live'; rows: ActivityRow[] } | { kind: 'soon' }
  counts: {
    participants: number
    activeParticipants: number
    cohorts: number
    activeCohorts: number
    programs: number
    organizations: number
    funders: number
    grants: number
    activeGrants: number
    media: number
    photos: number
    videos: number
    intakes: number
    newIntakes: number
    documents: number
    googleConnected: boolean
  }
}

const zeroCounts: DashboardData['counts'] = {
  participants: 0, activeParticipants: 0, cohorts: 0, activeCohorts: 0, programs: 0,
  organizations: 0, funders: 0, grants: 0, activeGrants: 0, media: 0, photos: 0,
  videos: 0, intakes: 0, newIntakes: 0, documents: 0, googleConnected: false,
}

export async function loadDashboard(supabase: SupabaseClient, role: string | null): Promise<DashboardData> {
  const [activeClients, newIntakes, counties, queue, stale, activity, counts] = await Promise.all([
    role ? countActive(supabase) : Promise.resolve<LiveCount>({ kind: 'soon' }),
    role ? countNewIntakes(supabase) : Promise.resolve<LiveCount>({ kind: 'soon' }),
    role ? countCounties(supabase) : Promise.resolve<CountyCounts>({ kind: 'soon' }),
    role ? loadFormQueue(supabase) : Promise.resolve({ available: false as const, counts: { draftsInProgress: 0, awaitingSignature: 0 }, rows: [] as FormQueueRow[] }),
    role ? loadStaleIntakes(supabase) : Promise.resolve('soon' as const),
    loadActivity(supabase, role),
    loadSurfaceCounts(supabase),
  ])

  const formsLive = queue.available
  const draftRows = queue.rows.filter((row) => row.status === 'draft')
  const missingFile = formsLive ? await missingFileLines(supabase, queue.rows) : 'soon'

  return {
    activeClients,
    newIntakes,
    drafts: formsLive ? { kind: 'live', value: queue.counts.draftsInProgress } : { kind: 'soon' },
    awaitingSignature: formsLive ? { kind: 'live', value: queue.counts.awaitingSignature } : { kind: 'soon' },
    counties,
    draftLinks: draftRows.slice(0, 8).map(formLink),
    unsigned: formsLive ? draftRows.slice(0, 8).map(formLink) : 'soon',
    missingFile,
    staleIntakes: stale,
    activity,
    counts,
  }
}

function formLink(row: FormQueueRow): DashLink {
  return {
    key: row.id,
    label: `${row.participantName} — ${row.title}`,
    href: `/admin/participants/${row.participantId}/forms/${row.id}`,
  }
}

async function countActive(supabase: SupabaseClient): Promise<LiveCount> {
  const result = await withRoster((hide) => {
    let query = supabase.from('participants').select('*', { count: 'exact', head: true }).eq('status', 'active')
    if (hide) query = query.is('deleted_at', null)
    return query
  })
  if (result.error) return { kind: 'soon' }
  return { kind: 'live', value: result.count ?? 0 }
}

async function countNewIntakes(supabase: SupabaseClient): Promise<LiveCount> {
  const { count, error } = await supabase
    .from('intake_requests')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', mountainWeekStart().toISOString())
  if (error) return { kind: 'soon' }
  return { kind: 'live', value: count ?? 0 }
}

async function countCounties(supabase: SupabaseClient): Promise<CountyCounts> {
  const bernalillo = await countyCount(supabase, 'bernalillo')
  const lea = await countyCount(supabase, 'lea')
  if (bernalillo === null || lea === null) return { kind: 'soon' }
  return { kind: 'live', bernalillo, lea }
}

async function countyCount(supabase: SupabaseClient, county: 'bernalillo' | 'lea'): Promise<number | null> {
  const result = await withRoster((hide) => {
    let query = supabase.from('participants').select('*', { count: 'exact', head: true }).eq('service_county', county)
    if (hide) query = query.is('deleted_at', null)
    return query
  })
  if (result.error) return null
  return result.count ?? 0
}

async function loadStaleIntakes(supabase: SupabaseClient): Promise<DashLink[] | 'soon'> {
  const cutoff = new Date(Date.now() - STALE_INTAKE_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('intake_requests')
    .select('id, full_name, updated_at')
    .in('status', [...OPEN_INTAKE_STATUSES])
    .lt('updated_at', cutoff)
    .order('updated_at', { ascending: true })
    .limit(8)
  if (error) return 'soon'
  return (data ?? []).map((row) => {
    const item = row as { id: string; full_name: string }
    return { key: item.id, label: item.full_name, href: '/admin/intakes' }
  })
}

async function loadActivity(supabase: SupabaseClient, role: string | null): Promise<DashboardData['activity']> {
  if (!role) return { kind: 'soon' }
  const rpc = await supabase.rpc('vs_dashboard_activity', { p_limit: 12 })
  if (!rpc.error && Array.isArray(rpc.data)) return { kind: 'live', rows: (rpc.data as ActivitySource[]).map(activityRow) }
  const missing = rpc.error && /does not exist|schema cache|vs_dashboard_activity/i.test(rpc.error.message)
  if (missing && (role === 'executive' || role === 'operator')) {
    const direct = await supabase
      .from('vs_audit_log')
      .select('id, actor_email, action, table_name, occurred_at')
      .order('occurred_at', { ascending: false })
      .limit(12)
    if (direct.error) return { kind: 'soon' }
    return { kind: 'live', rows: (direct.data ?? []).map((row) => activityRow(row as ActivitySource)) }
  }
  if (missing) return { kind: 'soon' }
  return { kind: 'live', rows: [] }
}

type ActivitySource = { id: string; actor_email: string; action: string; table_name: string; occurred_at: string }

function activityRow(row: ActivitySource): ActivityRow {
  return {
    id: row.id,
    who: actorLabel(row.actor_email),
    what: activityPhrase(row.action, row.table_name),
    occurredAt: row.occurred_at,
  }
}

async function missingFileLines(supabase: SupabaseClient, forms: FormQueueRow[]): Promise<DashLink[]> {
  const caseQuery = await supabase
    .from('vs_housing_cases')
    .select('id, participant_id, assistance_type, started_on')
    .eq('status', 'open')
    .limit(200)
  if (caseQuery.error) return []
  const cases = (caseQuery.data ?? []) as { id: string; participant_id: string; assistance_type: AssistanceKind; started_on: string | null }[]
  const ids = [...new Set(cases.map((row) => row.participant_id))]
  const [peopleQuery, markQuery] = await Promise.all([
    ids.length
      ? supabase.from('participants').select('id, first_name, last_name, preferred_name').in('id', ids)
      : Promise.resolve({ data: [] }),
    supabase.from('vs_housing_checklist_marks').select('case_id, item_key, state').limit(2000),
  ])
  const names = new Map<string, string>()
  for (const person of peopleQuery.data ?? []) {
    const row = person as { id: string; first_name: string; last_name: string; preferred_name: string | null }
    names.set(row.id, `${row.preferred_name?.trim() || row.first_name} ${row.last_name}`.trim())
  }
  const formsByCase: Record<string, Record<string, 'missing' | 'draft' | 'signed'>> = {}
  for (const row of forms) {
    formsByCase[row.caseId] ??= {}
    if (formByKey(row.formKey)) formsByCase[row.caseId][row.formKey] = row.status
  }
  const marksByCase: Record<string, Record<string, 'done' | 'missing' | 'na'>> = {}
  for (const mark of markQuery.data ?? []) {
    const row = mark as { case_id: string; item_key: string; state: 'done' | 'missing' | 'na' }
    marksByCase[row.case_id] ??= {}
    marksByCase[row.case_id][row.item_key] = row.state
  }
  return missingChecklistLines({
    asOf: todayInMountain(),
    cases: cases.map((row) => ({
      id: row.id,
      participantId: row.participant_id,
      participantName: names.get(row.participant_id) ?? 'Client',
      assistance: row.assistance_type,
      startedOn: row.started_on,
    })),
    formsByCase,
    marksByCase,
    signedOnByCase: {},
  }).slice(0, 8)
}

async function loadSurfaceCounts(supabase: SupabaseClient): Promise<DashboardData['counts']> {
  const n = async (run: () => PromiseLike<{ count: number | null }>) => (await run()).count ?? 0
  const [
    participants, activeParticipants, cohorts, activeCohorts, programs, organizations, funders,
    grants, activeGrants, media, photos, videos, intakes, newIntakes, documents, google,
  ] = await Promise.all([
    n(() => supabase.from('participants').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('participants').select('*', { count: 'exact', head: true }).eq('status', 'active')),
    n(() => supabase.from('cohorts').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('cohorts').select('*', { count: 'exact', head: true }).in('status', ['recruiting', 'active'])),
    n(() => supabase.from('programs').select('*', { count: 'exact', head: true }).eq('is_active', true)),
    n(() => supabase.from('organizations').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('organizations').select('*', { count: 'exact', head: true }).in('relationship_kind', ['funder', 'both'])),
    n(() => supabase.from('grants').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('grants').select('*', { count: 'exact', head: true }).in('status', ['drafting', 'submitted', 'awarded'])),
    n(() => supabase.from('media_items').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('media_items').select('*', { count: 'exact', head: true }).eq('kind', 'photo')),
    n(() => supabase.from('media_items').select('*', { count: 'exact', head: true }).eq('kind', 'video')),
    n(() => supabase.from('intake_requests').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('intake_requests').select('*', { count: 'exact', head: true }).eq('status', 'new')),
    n(() => supabase.from('vs_documents').select('*', { count: 'exact', head: true })),
    n(() => supabase.from('google_oauth_connections').select('*', { count: 'exact', head: true })),
  ])
  return {
    ...zeroCounts,
    participants, activeParticipants, cohorts, activeCohorts, programs, organizations, funders,
    grants, activeGrants, media, photos, videos, intakes, newIntakes, documents,
    googleConnected: google > 0,
  }
}
