import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { readZip } from '../../lib/export/zip'

/**
 * Phase 6 acceptance in a real browser at 390 and 1280: "Download my site". A paying owner with
 * their own photo on the home page makes a download, gets the zip, and the unzipped pages open
 * straight from the folder (no server, no internet). An owner with no plan gets the site file and
 * photos only. Test mode only: the zip comes straight from the studio, not a signed storage link.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Export tests need the local test-mode server')
const SHOTS = process.env.SHOTS_DIR

let n = 0
const freshIp = () => `198.42.${Math.floor(Math.random() * 250)}.${(++n % 250) + 1}`
const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phase6-${name}-${test.info().project.name}.png`, fullPage: true })
}
async function noSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`)
  expect(bad).toEqual([])
}

async function ownedSite(page: Page, plan: boolean): Promise<string> {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': freshIp() })
  await page.goto('/api/health')
  const { siteId } = await page.evaluate(async () => (await (await fetch('/api/dev/seed?fixture=kit-ready', { method: 'POST' })).json()) as { siteId: string })
  await page.goto(`/d/${siteId}`)
  await page.getByRole('link', { name: 'Make it mine' }).click()
  await page.waitForURL((u) => u.pathname.startsWith('/signin') || u.pathname.startsWith(`/claim/${siteId}`))
  if (new URL(page.url()).pathname.startsWith('/signin')) {
    await page.getByLabel('Email').fill(`owner-${uniq()}@mesa.example`)
    await page.getByRole('button', { name: 'Email me a code' }).click()
    await page.getByLabel('6-digit code').fill('246810')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL(new RegExp(`/claim/${siteId}`))
  }
  await page.getByLabel(/This is my business/).check()
  await page.getByRole('button', { name: 'Make it mine' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/edit`))
  expect((await page.request.post('/api/dev/state', { data: { action: 'plan', siteId, plan } })).status()).toBe(200)
  return siteId
}

/** The owner uploads their own photo and puts it in the home page hero (as the photo picker does). */
async function ownPhotoInHero(page: Page, siteId: string): Promise<string> {
  const origin = new URL(page.url()).origin
  const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 154, g: 52, b: 18 } } })
    .composite([{ input: Buffer.from('<svg width="1200" height="800"><circle cx="600" cy="400" r="260" fill="#F59E0B"/></svg>') }]).png().toBuffer()
  const up = await page.request.post('/api/assets', { headers: { origin }, multipart: { siteId, alt: 'Our truck at night', file: { name: 'truck.png', mimeType: 'image/png', buffer: png } } })
  expect(up.status()).toBe(201)
  const { id } = await up.json() as { id: string }
  const probe = await page.request.patch(`/api/sites/${siteId}/draft`, { headers: { origin }, data: { baseRev: 99999, ops: [{ op: 'set_section_hidden', pageId: 'x', sectionId: 'x', hidden: false }], source: 'click' } })
  expect(probe.status()).toBe(409)
  const { rev, doc } = await probe.json() as { rev: number; doc: { pages: { id: string; slug: string; sections: { id: string; type: string }[] }[] } }
  const home = doc.pages.find((p) => p.slug === '')!
  const hero = home.sections.find((s) => s.type === 'hero')!
  const set = await page.request.patch(`/api/sites/${siteId}/draft`, { headers: { origin }, data: { baseRev: rev, ops: [{ op: 'set_image', pageId: home.id, sectionId: hero.id, path: '/image', assetId: id, alt: 'Our truck at night' }], source: 'click' } })
  expect(set.status(), await set.text()).toBe(200)
  return id
}

function unzipTo(zip: Buffer): { dir: string; root: string; names: string[] } {
  const files = readZip(zip)
  const dir = mkdtempSync(join(tmpdir(), 'yk-export-'))
  for (const [name, data] of files) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), data) }
  const names = [...files.keys()]
  return { dir, root: names[0].split('/')[0], names }
}

test('a paying owner downloads their whole site and the pages open straight from the folder', async ({ page }) => {
  const siteId = await ownedSite(page, true)
  const photoId = await ownPhotoInHero(page, siteId)

  await page.goto(`/sites/${siteId}/publish`)
  await page.getByRole('link', { name: 'Download my site' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/download`))
  await expect(page.getByRole('heading', { name: 'Download my site', level: 1 })).toBeVisible()
  await expect(page.getByTestId('included')).toHaveCount(5)
  await expect(page.getByTestId('not-included')).toHaveCount(0)
  await noSeriousA11y(page)
  await shot(page, 'download-start')

  await page.getByTestId('make-export').click()
  await expect(page.getByTestId('export-result')).toContainText('Your download is ready')
  await expect(page.getByTestId('export-row')).toHaveCount(1)
  await expect(page.getByTestId('export-row')).toContainText('Full download')
  await noSeriousA11y(page)
  await shot(page, 'download-ready')

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download: Full download/ }).click()])
  expect(dl.suggestedFilename()).toMatch(/^[a-z0-9-]+-site\.zip$/)
  const { dir, root, names } = unzipTo(readFileSync((await dl.path())!))
  for (const f of ['README.txt', 'content/site.json', 'content/photos.json', `photos/photo-${photoId}.webp`, 'pages/index.html', 'pages/_site-assets/site.css', 'website/package.json', 'website/app/[[...path]]/route.js', 'website/site/pages.json', `website/public/assets/photo-${photoId}.webp`]) {
    expect(names, f).toContain(`${root}/${f}`)
  }
  const readme = readFileSync(join(dir, root, 'README.txt'), 'utf8')
  const site = JSON.parse(readFileSync(join(dir, root, 'content/site.json'), 'utf8')) as { brand: { colors: Record<string, string> } }
  for (const c of Object.values(site.brand.colors)) expect(readme).toContain(c)

  // Open the unzipped home page from disk, as an owner would on a phone or a computer.
  await page.goto(pathToFileURL(join(dir, root, 'pages/index.html')).href)
  await expect(page.locator('h1').first()).toBeVisible()
  const look = await page.evaluate(() => ({
    sheets: [...document.styleSheets].filter((s) => (s.href ?? '').endsWith('_site-assets/site.css')).length,
    broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
    photos: [...document.images].map((i) => i.getAttribute('src')),
    scripts: [...document.scripts].filter((s) => s.type !== 'application/ld+json').length,
    wide: document.documentElement.scrollWidth > window.innerWidth + 1,
  }))
  expect(look.sheets).toBe(1)
  expect(look.broken).toEqual([])
  expect(look.photos).toContain(`../photos/photo-${photoId}.webp`)
  expect(look.scripts).toBe(0)
  expect(look.wide).toBe(false) // nothing spills sideways at 390 or 1280
  await shot(page, 'opened-home')

  // Page links work inside the folder.
  const link = page.locator('a[href$=".html"]:not([href="index.html"])').first()
  if (await link.count()) {
    const href = (await link.getAttribute('href'))!
    await page.goto(new URL(href, page.url()).href)
    await expect(page.locator('h1, h2').first()).toBeVisible()
    await shot(page, 'opened-page')
  }
})

test('an owner with no plan gets the site file and photos only', async ({ page }) => {
  const siteId = await ownedSite(page, false)
  const photoId = await ownPhotoInHero(page, siteId)
  await page.goto(`/sites/${siteId}/download`)
  await expect(page.getByTestId('included')).toHaveCount(3)
  await expect(page.getByTestId('not-included')).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'Choose a plan' })).toBeVisible()
  await noSeriousA11y(page)
  await shot(page, 'download-no-plan')

  await page.getByTestId('make-export').click()
  await expect(page.getByTestId('export-result')).toContainText('Your download is ready')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /^Download: Site file and photos/ }).click()])
  const { dir, root, names } = unzipTo(readFileSync((await dl.path())!))
  expect(names).toContain(`${root}/content/site.json`)
  expect(names).toContain(`${root}/photos/photo-${photoId}.webp`)
  expect(names.some((x) => x.includes('/pages/') || x.includes('/website/'))).toBe(false)
  expect(readFileSync(join(dir, root, 'README.txt'), 'utf8')).toContain('come with every Yakini plan')
  await shot(page, 'download-no-plan-ready')

  // The README opens as plain text on any device.
  await page.goto(pathToFileURL(join(dir, root, 'README.txt')).href)
  await expect(page.locator('body')).toContainText('YOUR BRAND COLORS')
  await shot(page, 'opened-readme')
})
