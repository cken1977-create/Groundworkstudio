import { execSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { lintCopy } from '@yakini/ai'
import { loadSiteDoc } from '@yakini/site-schema'
import { createZip, readZip, safeEntryName } from '@/lib/export/zip'
import { EXPORT_INCLUDES, exportFolderName, exportTier, signedLinkSeconds } from '@/lib/exports'
import { form, jar, readySite, signIn, signInOperator, where } from './browser'

vi.mock('next/headers', async () => (await import('./browser')).headersMock)
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))

// Fake values that must never show up in a download.
const CANARIES = {
  SUPABASE_SERVICE_ROLE_KEY: 'canary-service-role-6001', VERCEL_API_TOKEN: 'canary-host-token-6002', RESEND_API_KEY: 'canary-mail-key-6003',
  IP_HASH_PEPPER: 'canary-pepper-6004', XAI_API_KEY: 'canary-model-key-6005', ELEVENLABS_API_KEY: 'canary-voice-key-6006', PAYPAL_CLIENT_SECRET: 'canary-pay-6007',
}
// The full download renders real pages with the published-page renderer and its stylesheet.
// Those are generated files (npm run build:site), so build them here when CI hasn't yet.
beforeAll(() => {
  const built = existsSync(join(process.cwd(), '.site-renderer', 'render.cjs')) && existsSync(join(process.cwd(), 'public', '_site-assets', 'site.css'))
  if (!built) execSync('npm run build:site', { cwd: process.cwd(), stdio: 'ignore' })
}, 120_000)
beforeAll(() => {
  vi.stubEnv('OPERATOR_EMAIL', 'ops@yakini.example'); vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '')
  for (const [k, v] of Object.entries(CANARIES)) vi.stubEnv(k, v)
})
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => jar.clear())

const ctx = (siteId: string) => ({ params: Promise.resolve({ siteId }) })
const rt = async () => (await import('@/lib/server/runtime')).getRuntime()
type Mem = {
  _state: { members: { tenantId: string; userId: string; role: 'owner' | 'editor' }[] }
  _p3: { audit: { action: string; targetId: string; details: Record<string, unknown> }[] }
  _p6: { exports: { id: string; siteId: string; expiresAt: Date | null; status: string }[] }
}
const mem = async () => (await rt()).store as unknown as Mem

async function make(siteId: string) {
  const { POST } = await import('@/app/api/sites/[siteId]/exports/route')
  return POST(form(`/api/sites/${siteId}/exports`, {}), ctx(siteId))
}
async function download(siteId: string, exportId: string) {
  const { GET } = await import('@/app/api/sites/[siteId]/exports/[exportId]/route')
  return GET(new Request(`https://studio.yakini.digital/api/sites/${siteId}/exports/${exportId}`), { params: Promise.resolve({ siteId, exportId }) })
}
const latest = async (siteId: string) => (await mem())._p6.exports.filter((e) => e.siteId === siteId).at(-1)!
async function zipOf(siteId: string) {
  const e = await latest(siteId)
  const res = await download(siteId, e.id)
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toBe('application/zip')
  expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="[a-z0-9-]+-site\.zip"$/)
  expect(res.headers.get('cache-control')).toContain('no-store')
  return readZip(Buffer.from(await res.arrayBuffer()))
}

/** A 2x2 WebP (real bytes; the export copies them as they are). */
const WEBP = Buffer.from('UklGRjoAAABXRUJQVlA4IC4AAACyAgCdASoCAAIALmk0mk0iIiIiIgBoSygABc6WWgAA/veff/0PP8bA//LwYAAA', 'base64')
async function addPhotos(tenantId: string) {
  const store = (await rt()).store
  const own = randomUUID(), made = randomUUID(), scrapedLogo = randomUUID()
  const base = { tenantId, bytes: WEBP, mime: 'image/webp' as const, width: 2, height: 2, sourceUrl: null, sha256: createHash('sha256').update(WEBP).digest('hex') }
  await store.saveAsset({ ...base, id: own, kind: 'image', alt: 'Our truck', source: 'upload', licenseKind: 'owner_upload', licenseNote: 'Uploaded by the owner in the editor', redistributable: true })
  await store.saveAsset({ ...base, id: made, kind: 'image', alt: 'Tacos', source: 'generated', licenseKind: 'generated', licenseNote: 'Made for this site by Yakini', redistributable: false,
    imagery: { variants: [], lqip: '', focus: { x: 0.5, y: 0.5 }, license: { provider: 'canary-provider', model: 'canary-model', prompt: 'canary prompt text', createdAt: new Date().toISOString() } } })
  await store.saveAsset({ ...base, id: scrapedLogo, kind: 'logo', alt: 'Logo', source: 'scraped', licenseKind: 'owner_site', licenseNote: 'From the business’s own public website', redistributable: false })
  return { own, made, scrapedLogo }
}
/** Put the owner's photo in the hero, the made-for-site photo in another image, and the scraped logo on. */
async function usePhotos(siteId: string, ids: { own: string; made: string; scrapedLogo: string }) {
  const store = (await rt()).store
  const site = (await store.getEditorSite(siteId))!
  const doc = loadSiteDoc(site.doc).doc
  let n = 0
  const swap = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(swap)
    if (v && typeof v === 'object') {
      const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]))
      if (typeof o.assetId === 'string' && 'alt' in o && n < 2) o.assetId = n++ === 0 ? ids.own : ids.made
      return o
    }
    return v
  }
  const next = loadSiteDoc(swap(doc)).doc
  next.brand.logo = { assetId: ids.scrapedLogo, alt: 'Logo' }
  const saved = await store.saveDraft({ siteId, baseRev: site.rev, doc: next })
  if (!saved.ok) throw new Error('save failed')
  return next
}
const text = (z: Map<string, Buffer>, name: string) => z.get(name)!.toString('utf8')
const allText = (z: Map<string, Buffer>) => [...z].filter(([n]) => !/\.(webp|png|jpe?g|woff2)$/.test(n)).map(([, b]) => b.toString('utf8')).join('\n')

describe('the zip file', () => {
  it('round-trips stored and deflated entries with UTF-8 names and checks every CRC', () => {
    const big = 'Mesa Street Tacos '.repeat(500)
    const z = createZip([{ name: 'a/README.txt', data: big }, { name: 'a/photos/x.webp', data: WEBP }, { name: 'a/menú.json', data: '{"ok":true}' }])
    expect(z.subarray(0, 4).toString('hex')).toBe('504b0304')
    const back = readZip(z)
    expect([...back.keys()]).toEqual(['a/README.txt', 'a/photos/x.webp', 'a/menú.json'])
    expect(back.get('a/README.txt')!.toString()).toBe(big)
    expect(back.get('a/photos/x.webp')!.equals(WEBP)).toBe(true)
    const bad = Buffer.from(z); bad[60] ^= 0xff
    expect(() => readZip(bad)).toThrow()
  })
  it('refuses unsafe or duplicate names', () => {
    for (const n of ['/etc/passwd', '../x', 'a/../b', 'a\\b', 'a//b', '', 'a/\u0001']) expect(safeEntryName(n)).toBe(false)
    expect(() => createZip([{ name: '../evil', data: 'x' }])).toThrow()
    expect(() => createZip([{ name: 'a', data: 'x' }, { name: 'a', data: 'y' }])).toThrow()
  })
})

describe('export rules', () => {
  it('the plan decides what is inside; operators get the full download', () => {
    expect(exportTier(false, 'owner')).toBe('content')
    expect(exportTier(true, 'owner')).toBe('full')
    expect(exportTier(false, 'operator')).toBe('full')
    expect(EXPORT_INCLUDES.content).toEqual(['site_file', 'images'])
    expect(EXPORT_INCLUDES.full).toEqual(['site_file', 'images', 'html', 'app'])
  })
  it('signed links never outlive the 24 hours', () => {
    const now = new Date('2026-12-01T00:00:00Z')
    expect(signedLinkSeconds(new Date('2026-12-02T00:00:00Z'), now)).toBe(86400)
    expect(signedLinkSeconds(new Date('2026-12-05T00:00:00Z'), now)).toBe(86400)
    expect(signedLinkSeconds(new Date('2026-12-01T01:00:00Z'), now)).toBe(3600)
    expect(signedLinkSeconds(new Date('2026-11-30T00:00:00Z'), now)).toBe(0)
  })
  it('folder names are plain', () => {
    expect(exportFolderName('mesa-tacos', 'Mesa')).toBe('mesa-tacos-site')
    expect(exportFolderName('draft-1a2b3c4d', 'Mesa Street Tacos & Más!')).toBe('mesa-street-tacos-mas-site')
    expect(exportFolderName('draft-x', '!!!')).toBe('my-site')
  })
})

describe('Download my site', () => {
  it('an owner with no plan gets the site file, their own photos and the README: no pages, no website folder', async () => {
    const s = await readySite({ plan: false })
    const ids = await addPhotos(s.tenantId)
    const doc = await usePhotos(s.siteId, ids)
    expect(where(await make(s.siteId))).toBe(`/sites/${s.siteId}/download?result=ready`)
    const z = await zipOf(s.siteId)
    const names = [...z.keys()]
    const root = names[0].split('/')[0]
    expect(root).toMatch(/-site$/)
    expect(names.every((n) => n.startsWith(`${root}/`))).toBe(true)
    expect(names).toContain(`${root}/README.txt`)
    expect(names).toContain(`${root}/content/site.json`)
    expect(names).toContain(`${root}/content/photos.json`)
    expect(names).toContain(`${root}/photos/photo-${ids.own}.webp`)
    expect(names.some((n) => n.includes('/pages/') || n.includes('/website/'))).toBe(false)

    // Only redistributable photos leave; the others are listed by id with a plain reason.
    expect(names.some((n) => n.includes(ids.made) || n.includes(ids.scrapedLogo))).toBe(false)
    expect(z.get(`${root}/photos/photo-${ids.own}.webp`)!.equals(WEBP)).toBe(true)
    const photos = JSON.parse(text(z, `${root}/content/photos.json`))
    expect(photos.photos).toEqual([expect.objectContaining({ id: ids.own, kind: 'photo', license: expect.objectContaining({ kind: 'owner_upload' }) })])
    expect(photos.leftOut).toEqual(expect.arrayContaining([{ id: ids.made, reason: 'made_for_site' }, { id: ids.scrapedLogo, reason: 'not_cleared' }]))

    // The site file is the doc, brand colours untouched (R6).
    const site = JSON.parse(text(z, `${root}/content/site.json`))
    expect(site).toEqual(JSON.parse(JSON.stringify(doc)))
    const readme = text(z, `${root}/README.txt`)
    for (const c of Object.values(doc.brand.colors)) expect(readme).toContain(c)
    expect(readme).toContain('come with every Yakini plan')
    expect(readme).toContain('Your logo is not in this download')
    expect(lintCopy(readme)).toEqual([])

    // No secret, licence prompt or provider anywhere (R11, R7, R8).
    const all = allText(z)
    for (const v of Object.values(CANARIES)) expect(all).not.toContain(v)
    expect(all).not.toMatch(/canary-(provider|model)|canary prompt/)

    // Audited: one download made, one click.
    const audit = (await mem())._p3.audit.filter((a) => a.targetId === s.siteId)
    expect(audit.filter((a) => a.action === 'export.create' && a.details.kind === 'site' && a.details.tier === 'content')).toHaveLength(1)
    expect(audit.filter((a) => a.action === 'export.download')).toHaveLength(1)
  })

  it('a paying owner also gets every page as plain files and a ready-to-host website folder', async () => {
    const s = await readySite({ plan: true })
    const ids = await addPhotos(s.tenantId)
    const doc = await usePhotos(s.siteId, ids)
    expect(where(await make(s.siteId))).toBe(`/sites/${s.siteId}/download?result=ready`)
    const z = await zipOf(s.siteId)
    const root = [...z.keys()][0].split('/')[0]
    const page = (slug: string) => `${root}/pages/${slug ? `${slug}.html` : 'index.html'}`
    for (const p of doc.pages) expect(z.has(page(p.slug))).toBe(true)
    expect(z.has(`${root}/pages/_site-assets/site.css`)).toBe(true)
    expect([...z.keys()].some((n) => n.startsWith(`${root}/pages/_site-assets/fonts/`) && n.endsWith('.woff2'))).toBe(true)
    for (const f of ['README.txt', 'package.json', 'next.config.mjs', '.gitignore', 'app/[[...path]]/route.js', 'site/pages.json', 'site/site.json', 'public/_site-assets/site.css']) {
      expect(z.has(`${root}/website/${f}`), f).toBe(true)
    }
    expect(z.has(`${root}/website/public/assets/photo-${ids.own}.webp`)).toBe(true)
    expect([...z.keys()].some((n) => n.includes(ids.made))).toBe(false)

    // The plain pages open from the folder: relative links, photos one folder up, our own stylesheet.
    const home = text(z, page(''))
    expect(home.startsWith('<!doctype html>')).toBe(true)
    expect(home).toContain('href="_site-assets/site.css"')
    expect(home).toContain(`src="../photos/photo-${ids.own}.webp"`)
    expect(home).not.toContain(ids.made)
    const other = doc.pages.find((p) => p.slug)!
    expect(home).toContain(`href="${other.slug}.html"`)
    expect(home).not.toMatch(/<script(?![^>]*application\/ld\+json)/) // no scripts except JSON-LD data
    expect(home).not.toContain('Site by Yakini')
    expect(home).not.toContain('Report this site')
    expect(home).not.toMatch(/action="/) // forms are off in a copy
    expect(text(z, `${root}/pages/_site-assets/site.css`)).not.toContain('url(/_site-assets/')

    // The website folder: absolute paths, the pages, and nothing to configure.
    const pages = JSON.parse(text(z, `${root}/website/site/pages.json`))
    expect(Object.keys(pages.pages).sort()).toEqual(doc.pages.map((p) => p.slug).sort())
    expect(pages.pages['']).toContain('href="/_site-assets/site.css"')
    expect(pages.pages['']).toContain(`src="/assets/photo-${ids.own}.webp"`)
    const pkg = JSON.parse(text(z, `${root}/website/package.json`))
    expect(pkg.scripts).toEqual({ dev: 'next dev', build: 'next build', start: 'next start' })
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['next', 'react', 'react-dom'])
    expect([...z.keys()].some((n) => /(^|\/)\.env/.test(n))).toBe(false)

    // Copy rules on what we wrote for the owner (R7, R8) and no secrets anywhere (R11).
    expect(lintCopy(text(z, `${root}/README.txt`))).toEqual([])
    expect(lintCopy(text(z, `${root}/website/README.txt`))).toEqual([])
    const all = allText(z)
    for (const v of Object.values(CANARIES)) expect(all).not.toContain(v)
    expect(all).not.toMatch(/canary-(provider|model)|canary prompt/)
    expect((await mem())._p3.audit.some((a) => a.targetId === s.siteId && a.action === 'export.create' && a.details.tier === 'full')).toBe(true)
  })

  it('the plan gate blocks: an owner with no plan cannot start a full download, even directly', async () => {
    const s = await readySite({ plan: false })
    await expect((await rt()).store.startSiteExport(s.siteId, s.userId, 'owner', true)).rejects.toMatchObject({ code: 'needs_plan' })
  })

  it('editors and strangers cannot make or download one', async () => {
    const s = await readySite({ plan: true })
    expect(where(await make(s.siteId))).toContain('result=ready')
    const e = await latest(s.siteId)
    jar.clear()
    const editor = await signIn(`editor-${randomUUID().slice(0, 6)}@mesa.example`)
    ;(await mem())._state.members.push({ tenantId: s.tenantId, userId: editor, role: 'editor' })
    expect(where(await make(s.siteId))).toBe(`/sites/${s.siteId}/download?result=owner_only`)
    expect(where(await download(s.siteId, e.id))).toBe(`/sites/${s.siteId}/download?result=owner_only`)
    jar.clear()
    await signIn('stranger@nowhere.example')
    expect((await make(s.siteId)).status).toBe(404)
    expect((await download(s.siteId, e.id)).status).toBe(404)
    // Cross-site posts are refused.
    const { POST } = await import('@/app/api/sites/[siteId]/exports/route')
    expect((await POST(form(`/api/sites/${s.siteId}/exports`, {}, { origin: 'https://evil.example' }), ctx(s.siteId))).status).toBe(403)
  })

  it('links end after 24 hours, a download only opens from its own site, and there are 5 a day', async () => {
    const s = await readySite({ plan: false })
    const other = await readySite({ plan: false }) // now signed in as this site's owner, not s's
    expect(where(await make(other.siteId))).toContain('result=ready')
    const theirs = await latest(other.siteId)
    expect((await download(s.siteId, theirs.id)).status).toBe(404) // not a member of s here
    expect(where(await download(other.siteId, randomUUID()))).toBe(`/sites/${other.siteId}/download?result=not_ready`)
    theirs.expiresAt = new Date(Date.now() - 1000)
    expect(where(await download(other.siteId, theirs.id))).toBe(`/sites/${other.siteId}/download?result=expired`)
    for (let i = 0; i < 4; i++) expect(where(await make(other.siteId))).toContain('result=ready')
    expect(where(await make(other.siteId))).toBe(`/sites/${other.siteId}/download?result=too_many`)
    expect(s.siteId).not.toBe(other.siteId)
  })

  it('operators can make a full download for a tenant with no plan (audited as operator)', async () => {
    const s = await readySite({ plan: false })
    await signInOperator()
    expect(where(await make(s.siteId))).toContain('result=ready')
    const z = await zipOf(s.siteId)
    expect([...z.keys()].some((n) => n.includes('/website/'))).toBe(true)
    const a = (await mem())._p3.audit.filter((x) => x.targetId === s.siteId && x.action.startsWith('export.'))
    expect(a.map((x) => x.details.actorKind)).toEqual(['operator', 'operator'])
  })

  it('the Download page shows what is included and the button (owner), and nothing to editors', async () => {
    const s = await readySite({ plan: false })
    const { default: Page } = await import('@/app/(studio)/sites/[siteId]/download/page')
    const { renderToStaticMarkup } = await import('react-dom/server')
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ siteId: s.siteId }), searchParams: Promise.resolve({}) }))
    expect(html).toContain('Make my download')
    expect(html).toContain(`action="/api/sites/${s.siteId}/exports"`)
    expect(html).toContain('come with every plan')
    expect((html.match(/data-testid="included"/g) ?? []).length).toBe(3)
    expect((html.match(/data-testid="not-included"/g) ?? []).length).toBe(2)
    expect(lintCopy(html.replace(/<[^>]+>/g, ' '))).toEqual([])
  })
})
