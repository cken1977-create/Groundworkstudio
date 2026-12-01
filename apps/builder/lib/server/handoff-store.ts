import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MemBase, MemPublishState } from './publish-store'

/**
 * Phase 5b storage: which hosting project serves a site, and the "Move to my accounts" checklist
 * (docs/spec/phase-5.md). Writes go through the server-only functions of migration
 * 20261201000100; the memory version mirrors them for tests. Only project references are kept,
 * never a token, password, key or setting value (R11).
 */
export type HandoffStep = 'hosting_account' | 'database_account' | 'added_yakini' | 'access_confirmed'
export const OWNER_STEPS: readonly HandoffStep[] = ['hosting_account', 'database_account', 'added_yakini']
export const ALL_STEPS: readonly HandoffStep[] = [...OWNER_STEPS, 'access_confirmed']
export type ServedBy = 'yakini' | 'client_account'

export type RuntimeLink = {
  servedBy: ServedBy
  hostingTeamRef: string | null
  hostingProjectRef: string | null
  databaseProjectRef: string | null
  /** Steps that are done, with when. */
  steps: Partial<Record<HandoffStep, string>>
  updatedAt: Date | null
}
export const DEFAULT_LINK: RuntimeLink = { servedBy: 'yakini', hostingTeamRef: null, hostingProjectRef: null, databaseProjectRef: null, steps: {}, updatedAt: null }

export type HandoffErrorCode = 'not_found' | 'taken_down' | 'already_moved' | 'owner_steps_first' | 'operator_only'
  | 'needs_agreement' | 'checklist_incomplete' | 'needs_project'
export class HandoffError extends Error {
  constructor(public readonly code: HandoffErrorCode) { super(code); this.name = 'HandoffError' }
}
const CODES: HandoffErrorCode[] = ['taken_down', 'already_moved', 'owner_steps_first', 'operator_only', 'needs_agreement', 'checklist_incomplete', 'needs_project']

/** A project reference: letters, digits, dot, dash, underscore (the same rule as the database). */
export const REF = /^[A-Za-z0-9_.-]{1,100}$/

export interface HandoffStore {
  runtimeLink(siteId: string): Promise<RuntimeLink>
  setHandoffStep(siteId: string, userId: string, step: HandoffStep, done: boolean, actorKind: 'owner' | 'operator'): Promise<void>
  setSiteRuntime(siteId: string, userId: string, servedBy: ServedBy, refs: { team: string | null; project: string | null; database: string | null }): Promise<void>
  recordRuntimeConfigExport(siteId: string, userId: string, actorKind: 'owner' | 'operator'): Promise<void>
  /** R12: the tenant has a signed agreement (`tenants.agreement_signed_at`). */
  agreementSigned(tenantId: string): Promise<boolean>
}

export function createSupabaseHandoffStore(db: SupabaseClient<any, any, any>): HandoffStore { // eslint-disable-line @typescript-eslint/no-explicit-any
  const fail = (what: string, error: { message?: string } | null): never => {
    for (const code of CODES) if (error?.message?.includes(code)) throw new HandoffError(code)
    if (error?.message?.includes('not_found')) throw new HandoffError('not_found')
    throw new Error(`handoff ${what} failed`)
  }
  return {
    async runtimeLink(siteId) {
      const { data, error } = await db.from('site_runtime_links')
        .select('served_by, hosting_team_ref, hosting_project_ref, database_project_ref, handoff_steps, updated_at').eq('site_id', siteId).maybeSingle()
      if (error) fail('read', error)
      if (!data) return { ...DEFAULT_LINK, steps: {} }
      const raw = (data.handoff_steps ?? {}) as Record<string, unknown>
      const steps: RuntimeLink['steps'] = {}
      for (const s of ALL_STEPS) if (typeof raw[s] === 'string') steps[s] = raw[s] as string
      return {
        servedBy: data.served_by as ServedBy, hostingTeamRef: (data.hosting_team_ref as string) ?? null,
        hostingProjectRef: (data.hosting_project_ref as string) ?? null, databaseProjectRef: (data.database_project_ref as string) ?? null,
        steps, updatedAt: data.updated_at ? new Date(data.updated_at as string) : null,
      }
    },
    async setHandoffStep(siteId, userId, step, done, actorKind) {
      const { error } = await db.rpc('set_handoff_step', { p_site: siteId, p_user: userId, p_step: step, p_done: done, p_actor_kind: actorKind })
      if (error) fail('step', error)
    },
    async setSiteRuntime(siteId, userId, servedBy, refs) {
      const { error } = await db.rpc('set_site_runtime', { p_site: siteId, p_user: userId, p_served_by: servedBy, p_team: refs.team, p_project: refs.project, p_database: refs.database })
      if (error) fail('serve', error)
    },
    async recordRuntimeConfigExport(siteId, userId, actorKind) {
      const { error } = await db.rpc('record_runtime_config_export', { p_site: siteId, p_user: userId, p_actor_kind: actorKind })
      if (error) fail('export', error)
    },
    async agreementSigned(tenantId) {
      const { data, error } = await db.from('tenants').select('agreement_signed_at').eq('id', tenantId).maybeSingle()
      if (error) fail('agreement', error)
      return Boolean(data?.agreement_signed_at)
    },
  }
}

/** What the memory hand-off store adds to the memory state (tests and the local e2e server). */
export type MemHandoffState = { links: Map<string, RuntimeLink>; agreements: Map<string, boolean> }

export function createMemoryHandoffStore(base: MemBase, p3: MemPublishState): HandoffStore & { _p5: MemHandoffState } {
  const st: MemHandoffState = { links: new Map(), agreements: new Map() }
  const site = (siteId: string) => {
    const s = base.sites.get(siteId)
    if (!s || s.deleted) throw new HandoffError('not_found')
    return s
  }
  const link = (siteId: string) => {
    let l = st.links.get(siteId)
    if (!l) { l = { ...DEFAULT_LINK, steps: {} }; st.links.set(siteId, l) }
    return l
  }
  const audit = (tenantId: string, action: string, siteId: string, details: Record<string, unknown>) => p3.audit.push({ tenantId, action, targetId: siteId, details })
  return {
    _p5: st,
    async runtimeLink(siteId) {
      const l = st.links.get(siteId)
      return l ? structuredClone(l) : { ...DEFAULT_LINK, steps: {} }
    },
    async setHandoffStep(siteId, userId, step, done, actorKind) {
      if (step === 'access_confirmed' && actorKind !== 'operator') throw new HandoffError('operator_only')
      const s = site(siteId)
      if (s.takenDown) throw new HandoffError('taken_down')
      const l = link(siteId)
      if (l.servedBy === 'client_account') throw new HandoffError('already_moved')
      if (done) {
        if (step === 'access_confirmed' && !OWNER_STEPS.every((x) => l.steps[x])) throw new HandoffError('owner_steps_first')
        l.steps[step] = new Date().toISOString()
      } else {
        delete l.steps[step]
        if (step !== 'access_confirmed') delete l.steps.access_confirmed
      }
      l.updatedAt = new Date()
      audit(s.tenantId, 'handoff.step', siteId, { step, done, by: userId })
    },
    async setSiteRuntime(siteId, userId, servedBy, refs) {
      const s = site(siteId)
      const l = link(siteId)
      const from = l.servedBy
      if (servedBy === 'client_account') {
        if (s.takenDown) throw new HandoffError('taken_down')
        if (!st.agreements.get(s.tenantId)) throw new HandoffError('needs_agreement')
        if (!ALL_STEPS.every((x) => l.steps[x])) throw new HandoffError('checklist_incomplete')
        if (!refs.project || !refs.database) throw new HandoffError('needs_project')
        Object.assign(l, { servedBy, hostingTeamRef: refs.team, hostingProjectRef: refs.project, databaseProjectRef: refs.database, updatedAt: new Date() })
      } else {
        Object.assign(l, { servedBy, hostingTeamRef: null, hostingProjectRef: null, databaseProjectRef: null, updatedAt: new Date() })
      }
      audit(s.tenantId, 'runtime.serve', siteId, { served_by: servedBy, from, by: userId })
    },
    async recordRuntimeConfigExport(siteId, userId, actorKind) {
      const s = site(siteId)
      audit(s.tenantId, 'export.create', siteId, { kind: 'runtime_config', by: userId, actorKind })
    },
    async agreementSigned(tenantId) { return Boolean(st.agreements.get(tenantId)) },
  }
}
