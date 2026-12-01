import 'server-only'
import { buildRuntimeConfig } from '@/lib/handoff/runtime-config'
import { HandoffError, REF, type HandoffStep, type RuntimeLink, type ServedBy } from './handoff-store'
import { canPublish, type Manager } from './publish'
import type { Runtime } from './runtime'
import { phase3Settings } from './settings'

/**
 * Phase 5b "Move to my accounts" (docs/spec/phase-5.md, core 13.1/13.6, R3, R12): a checklist the
 * owner and Yakini work through, a settings file with names only, and the record of which project
 * serves the site. The deploy into the client's accounts is an operator job outside the studio;
 * nothing here copies a secret, signs in to a client account or moves a domain by itself.
 */
export type HandoffResultCode = 'owner_only' | 'operator_only' | 'needs_plan' | 'taken_down' | 'already_moved' | 'owner_steps_first'
  | 'needs_agreement' | 'checklist_incomplete' | 'needs_project' | 'bad_ref' | 'bad_input' | 'step_saved' | 'moved' | 'moved_back'

export const HANDOFF_RESULTS: Record<HandoffResultCode, string> = {
  owner_only: 'Only the owner can change this.',
  operator_only: 'Only Yakini can do this step.',
  needs_plan: 'Choose a plan first. Moving to your own accounts comes with every plan.',
  taken_down: 'Your site is paused. Please contact Yakini.',
  already_moved: 'Your site already runs on your own accounts.',
  owner_steps_first: 'The owner’s three steps come first.',
  needs_agreement: 'Your Yakini agreement needs to be signed first. Please contact Yakini.',
  checklist_incomplete: 'Every step on the list needs to be done first.',
  needs_project: 'Type both project references.',
  bad_ref: 'A project reference can only use letters, numbers, dots, dashes and underscores.',
  bad_input: 'Please try that again.',
  step_saved: 'Saved.',
  moved: 'Recorded: the site now runs on the client’s own accounts.',
  moved_back: 'Recorded: the site runs on Yakini’s hosting again.',
}

export type HandoffView = {
  link: RuntimeLink
  agreement: boolean
  plan: boolean
  domainLive: boolean
  manage: boolean
  operator: boolean
}

export async function handoffView(rt: Runtime, m: Manager): Promise<HandoffView> {
  const [link, agreement, domains] = await Promise.all([
    rt.store.runtimeLink(m.site.siteId), rt.store.agreementSigned(m.site.tenantId), rt.store.customDomains(m.site.siteId),
  ])
  return {
    link, agreement, plan: m.info.hasPlan, domainLive: domains[0]?.status === 'active',
    manage: canPublish(m.role), operator: m.role === 'operator',
  }
}

const actor = (m: Manager): 'owner' | 'operator' => (m.role === 'operator' ? 'operator' : 'owner')

function gate(m: Manager): HandoffResultCode | null {
  if (!canPublish(m.role)) return 'owner_only'
  if (!m.info.hasPlan && m.role !== 'operator') return 'needs_plan'
  if (m.info.takedown) return 'taken_down'
  return null
}

async function attempt(run: () => Promise<void>, ok: HandoffResultCode): Promise<HandoffResultCode> {
  try {
    await run()
    return ok
  } catch (e) {
    if (e instanceof HandoffError && e.code !== 'not_found') return e.code
    throw e
  }
}

export async function setStep(rt: Runtime, m: Manager, step: HandoffStep, done: boolean): Promise<HandoffResultCode> {
  const g = gate(m)
  if (g) return g
  if (step === 'access_confirmed' && m.role !== 'operator') return 'operator_only'
  return attempt(() => rt.store.setHandoffStep(m.site.siteId, m.user.id, step, done, actor(m)), 'step_saved')
}

export async function setServing(rt: Runtime, m: Manager, servedBy: ServedBy, refs: { team: string; project: string; database: string }): Promise<HandoffResultCode> {
  if (m.role !== 'operator') return 'operator_only'
  if (servedBy === 'yakini') return attempt(() => rt.store.setSiteRuntime(m.site.siteId, m.user.id, 'yakini', { team: null, project: null, database: null }), 'moved_back')
  const team = refs.team.trim(), project = refs.project.trim(), database = refs.database.trim()
  if (!project || !database) return 'needs_project'
  if (![project, database, ...(team ? [team] : [])].every((x) => REF.test(x))) return 'bad_ref'
  return attempt(() => rt.store.setSiteRuntime(m.site.siteId, m.user.id, 'client_account', { team: team || null, project, database }), 'moved')
}

/** The settings file (names only). Operators only; every download is audited. */
export async function runtimeConfigFile(rt: Runtime, m: Manager): Promise<{ filename: string; body: string } | HandoffResultCode> {
  if (m.role !== 'operator') return 'operator_only'
  const [link, domains] = await Promise.all([rt.store.runtimeLink(m.site.siteId), rt.store.customDomains(m.site.siteId)])
  const slug = m.info.slug && !m.info.slug.startsWith('draft-') ? m.info.slug : null
  const config = buildRuntimeConfig({
    siteId: m.site.siteId, slug: m.info.slug, publishedNumber: m.info.publishedNumber,
    freeAddress: slug ? `${slug}.${phase3Settings().rootDomain}` : null,
    domains: domains.map((d) => ({ hostname: d.hostname, status: d.status, isPrimary: d.isPrimary, records: d.check?.records ?? [] })),
    link, generatedAt: new Date(),
  })
  await rt.store.recordRuntimeConfigExport(m.site.siteId, m.user.id, 'operator')
  return { filename: `${slug ?? m.site.siteId}-runtime-config.json`, body: `${JSON.stringify(config, null, 2)}\n` }
}
