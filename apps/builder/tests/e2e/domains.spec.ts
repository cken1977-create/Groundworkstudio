import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Phase 5 acceptance in a real browser at 390 and 1280: a paying, signed owner connects their own
 * domain, sees the DNS records, waits for the secure lock, the domain goes live and becomes the
 * main address (with the DNS health page), then is removed; and the "Move to my accounts" checklist.
 * Test mode only: Vercel is never contacted; /api/dev/domains plays the part of DNS.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Domain tests need the local test-mode server')
const SHOTS = process.env.SHOTS_DIR
const PORT = Number(process.env.E2E_PORT || 3100)

let n = 0
const freshIp = () => `198.41.${Math.floor(Math.random() * 250)}.${(++n % 250) + 1}`
const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/phase5-${name}-${test.info().project.name}.png`, fullPage: true })
}
async function paidPublishedSite(page: Page): Promise<{ siteId: string; slug: string }> {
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
  expect((await page.request.post('/api/dev/state', { data: { action: 'plan', siteId, plan: true } })).status()).toBe(200)
  expect((await page.request.post('/api/dev/state', { data: { action: 'agreement', siteId, signed: true } })).status()).toBe(200)
  await page.goto(`/sites/${siteId}/publish`)
  const slug = `dom-${uniq()}`
  await page.getByLabel('Pick the first part of your address').fill(slug)
  await expect(page.locator('#slug-msg')).toContainText('is free')
  await page.getByTestId('publish').click()
  await expect(page.getByText(`${slug}.yakini.digital`).first()).toBeVisible({ timeout: 20_000 })
  return { siteId, slug }
}
/** Zero serious or critical accessibility problems on the page as shown (same bar as design-a11y). */
async function noSeriousA11y(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(bad).toEqual([])
}
const visit = (page: Page, host: string) => page.request.get(`http://localhost:${PORT}/`, { headers: { host }, failOnStatusCode: false, maxRedirects: 0 })

test('an owner connects their own domain, adds the records, it goes live as the main address, then removes it', async ({ page }) => {
  const { siteId, slug } = await paidPublishedSite(page)
  const name = `mesa${uniq()}.com`

  await page.reload()
  await page.getByRole('link', { name: 'Use your own domain' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/domain`))
  await shot(page, 'domain-empty')
  await page.getByLabel('Your domain').fill(`www.${name}`)
  await page.getByRole('button', { name: 'Connect domain' }).click()
  await expect(page.getByRole('status')).toContainText('Domain added')
  const records = page.getByTestId('dns-records')
  await expect(records).toContainText('216.150.1.1')
  await expect(records.locator('tbody tr')).toHaveCount(2)
  await expect(records).toContainText('CNAME')
  await expect(page.getByTestId('domain-status').first()).toContainText('Waiting for your DNS records')
  await shot(page, 'domain-records')

  // Not live yet: the free address still serves the site.
  expect((await visit(page, `${slug}.yakini.digital`)).status()).toBe(200)

  // The owner adds the records; DNS catches up; Check now.
  for (const h of [name, `www.${name}`]) expect((await page.request.post('/api/dev/domains', { data: { name: h, pointed: true } })).status()).toBe(200)
  await page.getByRole('button', { name: 'Check now' }).click()
  await expect(page.getByRole('status')).toContainText('Your domain works')
  await expect(page.getByTestId('domain-status').first()).toContainText('Working')
  await expect(page.getByTestId('domain-status').first()).toContainText('(main address)')
  await expect(page.getByTestId('dns-records')).toHaveCount(0)
  await shot(page, 'domain-live')

  // Phase 5: the "your domain is live" page with the DNS health check.
  await page.getByRole('link', { name: 'See your domain check' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/domain/live`))
  await expect(page.getByRole('heading', { name: 'Your domain is live' })).toBeVisible()
  await expect(page.getByTestId('check-ssl')).toContainText('secure lock')
  await expect(page.getByTestId('check-free')).toContainText(`${slug}.yakini.digital`)
  await expect(page.getByTestId('dns-health')).toContainText('Found')
  await shot(page, 'domain-live-check')
  await noSeriousA11y(page)
  await page.goto(`/sites/${siteId}/domain`)

  // The domain serves the site; the free address and www forward to it.
  expect((await visit(page, name)).status()).toBe(200)
  for (const h of [`${slug}.yakini.digital`, `www.${name}`]) {
    const r = await visit(page, h)
    expect([301, 302, 307, 308]).toContain(r.status())
    expect(r.headers().location).toMatch(new RegExp(`^https://${name.replace(/\./g, '\\.')}/?`))
  }

  // Remove: needs the tick; the free address is main again.
  await page.getByLabel(`I want to remove ${name}`).check()
  await page.getByRole('button', { name: 'Remove domain' }).click()
  await expect(page.getByRole('status')).toContainText('Domain removed')
  await expect(page.getByRole('button', { name: 'Connect domain' })).toBeVisible()
  expect((await visit(page, `${slug}.yakini.digital`)).status()).toBe(200)
  expect((await visit(page, name)).status()).not.toBe(200)
})

test('a domain that needs ownership proof shows the TXT record', async ({ page }) => {
  const { siteId } = await paidPublishedSite(page)
  await page.goto(`/sites/${siteId}/domain`)
  await page.getByLabel('Your domain').fill(`shop.needs-txt${uniq()}.org`)
  await page.getByRole('button', { name: 'Connect domain' }).click()
  await expect(page.getByTestId('dns-records')).toContainText('TXT')
  await expect(page.getByTestId('dns-records')).toContainText('vc-domain-verify=')
  await expect(page.getByTestId('domain-status').first()).toContainText('Waiting for the TXT record')
  await shot(page, 'domain-txt')
})

test('a pointed domain waits for the secure lock before it goes live', async ({ page }) => {
  const { siteId } = await paidPublishedSite(page)
  const name = `shop.slow-ssl${uniq()}.org`
  await page.goto(`/sites/${siteId}/domain`)
  await page.getByLabel('Your domain').fill(name)
  await page.getByRole('button', { name: 'Connect domain' }).click()
  expect((await page.request.post('/api/dev/domains', { data: { name, pointed: true } })).status()).toBe(200)
  await page.getByRole('button', { name: 'Check now' }).click()
  await expect(page.getByTestId('domain-status').first()).toContainText('Turning on the secure lock')
  await expect(page.getByTestId('dns-records')).toHaveCount(0)
  await shot(page, 'domain-ssl-wait')
  await noSeriousA11y(page)
  expect((await visit(page, name)).status()).not.toBe(200)
  expect((await page.request.post('/api/dev/domains', { data: { name, secure: true } })).status()).toBe(200)
  await page.getByRole('button', { name: 'Check now' }).click()
  await expect(page.getByTestId('domain-status').first()).toContainText('Working')
})

test('without a signed agreement the domain form explains what to do', async ({ page }) => {
  const { siteId } = await paidPublishedSite(page)
  expect((await page.request.post('/api/dev/state', { data: { action: 'agreement', siteId, signed: false } })).status()).toBe(200)
  await page.goto(`/sites/${siteId}/domain`)
  await expect(page.getByTestId('needs-agreement')).toContainText('agreement')
  await expect(page.getByRole('button', { name: 'Connect domain' })).toHaveCount(0)
})

test('Move to my accounts: the owner works through their steps, then Yakini confirms and records the move', async ({ page, context }) => {
  const { siteId } = await paidPublishedSite(page)
  await page.goto(`/sites/${siteId}/publish`)
  await page.getByRole('link', { name: 'Move to my own accounts' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/move`))
  await expect(page.getByTestId('operator-tools')).toHaveCount(0)
  await shot(page, 'move-start')
  for (const label of ['I have my own hosting account', 'I have my own database account', 'I added Yakini as a member of both accounts']) {
    await page.getByRole('button', { name: `Done: ${label}` }).click()
    await expect(page.getByRole('status')).toContainText('Saved')
    await expect(page.getByRole('button', { name: `Undo: ${label}` })).toBeVisible()
  }
  await shot(page, 'move-owner-done')
  await noSeriousA11y(page)

  // Yakini (an operator) signs in on the same site.
  const opEmail = `ops-${uniq()}@yakini.example`
  expect((await page.request.post('/api/dev/state', { data: { action: 'operator', email: opEmail, canOverridePublish: false, canTakedown: false } })).status()).toBe(200)
  await context.clearCookies()
  await page.goto(`/signin?next=${encodeURIComponent(`/sites/${siteId}/move`)}`)
  await page.getByLabel('Email').fill(opEmail)
  await page.getByRole('button', { name: 'Email me a code' }).click()
  await page.getByLabel('6-digit code').fill('246810')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(new RegExp(`/sites/${siteId}/move`))
  await expect(page.getByTestId('operator-tools')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm access to both accounts' }).click()
  await expect(page.getByRole('status')).toContainText('Saved')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download settings file (names only)' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/runtime-config\.json$/)

  await page.getByLabel('Hosting project reference').fill('prj_client_test')
  await page.getByLabel('Database project reference').fill('db_client_test')
  await page.getByRole('button', { name: 'Record the move' }).click()
  await expect(page.getByRole('status')).toContainText('client’s own accounts')
  await expect(page.getByTestId('moved')).toBeVisible()
  await expect(page.getByTestId('serving-refs')).toContainText('prj_client_test')
  await shot(page, 'move-recorded')
  await noSeriousA11y(page)
  await page.getByRole('button', { name: 'Record a move back to Yakini hosting' }).click()
  await expect(page.getByRole('status')).toContainText('Yakini’s hosting again')
})
