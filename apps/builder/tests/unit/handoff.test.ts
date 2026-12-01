import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildRuntimeConfig, RUNTIME_SETTINGS } from '@/lib/handoff/runtime-config'
import { form, jar, p5State, readySite, signIn, signInOperator, where } from './browser'

vi.mock('next/headers', async () => (await import('./browser')).headersMock)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))

// Fake values that must never show up in the settings file or any response.
const CANARIES = { SUPABASE_SERVICE_ROLE_KEY: 'canary-service-role-0001', VERCEL_API_TOKEN: 'canary-host-token-0002', RESEND_API_KEY: 'canary-mail-key-0003', IP_HASH_PEPPER: 'canary-pepper-0004' }
beforeAll(() => {
  vi.stubEnv('OPERATOR_EMAIL', 'ops@yakini.example'); vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '')
  for (const [k, v] of Object.entries(CANARIES)) vi.stubEnv(k, v)
})
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => jar.clear())

const ctx = (siteId: string) => ({ params: Promise.resolve({ siteId }) })
const rt = async () => (await import('@/lib/server/runtime')).getRuntime()
async function move(siteId: string, fields: Record<string, string>) {
  const { POST } = await import('@/app/api/sites/[siteId]/move/route')
  return POST(form(`/api/sites/${siteId}/move`, fields), ctx(siteId))
}
async function config(siteId: string) {
  const { POST } = await import('@/app/api/sites/[siteId]/move/config/route')
  return POST(form(`/api/sites/${siteId}/move/config`, {}), ctx(siteId))
}
const step = (siteId: string, s: string, done = true) => move(siteId, { action: 'step', step: s, done: done ? '1' : '0' })

describe('the settings file (names only)', () => {
  it('lists setting names and purposes, never a value', () => {
    const c = buildRuntimeConfig({
      siteId: 's1', slug: 'mesa', publishedNumber: 3, freeAddress: 'mesa.yakini.digital',
      domains: [{ hostname: 'mesa.com', status: 'active', isPrimary: true, records: [{ type: 'A', host: '@', value: '216.150.1.1' }] }],
      link: { servedBy: 'yakini', hostingTeamRef: null, hostingProjectRef: null, databaseProjectRef: null }, generatedAt: new Date('2026-12-01T00:00:00Z'),
    })
    for (const s of c.settings) expect(Object.keys(s).sort()).toEqual(['name', 'purpose', 'required', 'secret', 'where'])
    expect(c.settings.map((s) => s.name)).toEqual(RUNTIME_SETTINGS.map((s) => s.name))
    for (const s of RUNTIME_SETTINGS) expect(s.name).toMatch(/^[A-Z][A-Z0-9_]+$/)
    const { domains, ...rest } = c
    expect(JSON.stringify(rest)).not.toMatch(/"value"|"secretValue"|"token"|"password"/i) // only DNS records carry a value
    expect(domains).toHaveLength(1)
    expect(c.domains[0].records[0].value).toBe('216.150.1.1')
  })
})

describe('Move to my accounts', () => {
  it('owner ticks their steps; the operator confirms access, downloads the file and records the move (R12 enforced)', async () => {
    const s = await readySite({ agreement: false })
    const page = `/sites/${s.siteId}/move`
    expect(where(await step(s.siteId, 'hosting_account'))).toBe(`${page}?result=step_saved`)
    expect(where(await step(s.siteId, 'access_confirmed'))).toBe(`${page}?result=operator_only`)
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'client_account', project: 'prj_1', database: 'db_1' }))).toBe(`${page}?result=operator_only`)
    expect((await config(s.siteId)).status).toBe(403)
    expect(where(await step(s.siteId, 'password'))).toBe(`${page}?result=bad_input`)
    await step(s.siteId, 'database_account')

    const r = await rt()
    expect(Object.keys((await r.store.runtimeLink(s.siteId)).steps)).toEqual(['hosting_account', 'database_account'])

    // The owner is still signed in in this jar; switch to an operator.
    const ownerJar = new Map(jar)
    await signInOperator()
    expect(where(await step(s.siteId, 'access_confirmed'))).toBe(`${page}?result=owner_steps_first`)
    jar.clear(); for (const [k, v] of ownerJar) jar.set(k, v)
    await step(s.siteId, 'added_yakini')
    await signInOperator()
    expect(where(await step(s.siteId, 'access_confirmed'))).toBe(`${page}?result=step_saved`)

    // Settings file: names only, audited, no secret value anywhere.
    const res = await config(s.siteId)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="[a-z0-9-]+-runtime-config\.json"/)
    const body = await res.text()
    for (const v of Object.values(CANARIES)) expect(body).not.toContain(v)
    const parsed = JSON.parse(body)
    expect(parsed.format).toBe('yakini.runtime-config/1')
    expect(parsed.settings.map((x: { name: string }) => x.name)).toContain('SUPABASE_SERVICE_ROLE_KEY')
    const audit = (r.store as unknown as { _p3: { audit: { action: string; targetId: string; details: Record<string, unknown> }[] } })._p3.audit
    expect(audit.some((a) => a.action === 'export.create' && a.targetId === s.siteId && a.details.kind === 'runtime_config')).toBe(true)

    // R12: no agreement, no move. Then bad references, then the move, then the rollback.
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'client_account', project: 'prj_1', database: 'db_1' }))).toBe(`${page}?result=needs_agreement`)
    ;(await p5State()).agreements.set(s.tenantId, true)
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'client_account', project: 'prj 1; drop', database: 'db_1' }))).toBe(`${page}?result=bad_ref`)
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'client_account', project: '', database: 'db_1' }))).toBe(`${page}?result=needs_project`)
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'client_account', team: 'team_c', project: 'prj_1', database: 'db_1' }))).toBe(`${page}?result=moved`)
    expect(await r.store.runtimeLink(s.siteId)).toMatchObject({ servedBy: 'client_account', hostingTeamRef: 'team_c', hostingProjectRef: 'prj_1', databaseProjectRef: 'db_1' })
    expect(where(await step(s.siteId, 'hosting_account', false))).toBe(`${page}?result=already_moved`)
    expect(where(await move(s.siteId, { action: 'serve', served_by: 'yakini' }))).toBe(`${page}?result=moved_back`)
    expect(await r.store.runtimeLink(s.siteId)).toMatchObject({ servedBy: 'yakini', hostingProjectRef: null })
    expect(audit.filter((a) => a.targetId === s.siteId && a.action === 'runtime.serve')).toHaveLength(2)
  })

  it('unticking an owner step clears the operator’s access check', async () => {
    const s = await readySite()
    for (const x of ['hosting_account', 'database_account', 'added_yakini']) await step(s.siteId, x)
    const ownerJar = new Map(jar)
    await signInOperator()
    await step(s.siteId, 'access_confirmed')
    jar.clear(); for (const [k, v] of ownerJar) jar.set(k, v)
    await step(s.siteId, 'database_account', false)
    const steps = (await (await rt()).store.runtimeLink(s.siteId)).steps
    expect(Object.keys(steps).sort()).toEqual(['added_yakini', 'hosting_account'])
  })

  it('plan gate: an owner without a plan can’t start; editors and strangers can’t touch it', async () => {
    const s = await readySite({ plan: false })
    expect(where(await step(s.siteId, 'hosting_account'))).toMatch(/result=needs_plan/)
    jar.clear(); await signIn()
    expect((await step(s.siteId, 'hosting_account')).status).toBe(404)
    expect((await config(s.siteId)).status).toBe(404)
  })

  it('refuses a request from another site (origin check)', async () => {
    const s = await readySite()
    const { POST } = await import('@/app/api/sites/[siteId]/move/route')
    const res = await POST(form(`/api/sites/${s.siteId}/move`, { action: 'step', step: 'hosting_account', done: '1' }, { origin: 'https://evil.example' }), ctx(s.siteId))
    expect(res.status).toBe(403)
  })
})
