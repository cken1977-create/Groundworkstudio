import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * Destiny's voice in the Help tab (spec 10.6), at 390 and 1280. The local server runs with voice
 * switched off (as production does until Clarence turns it on), so the "off" check is real. The
 * "on" checks stand in for the server's signed answer and the audio, so no voice is ever bought in
 * CI; the server side of voice is covered by tests/unit/destiny-voice.test.ts.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Editor tests need the local test-mode server')
const SHOTS = process.env.SHOTS_DIR
const SILENT_MP3 = Buffer.from('/+MYxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV', 'base64')

let n = 0
const freshIp = () => `198.19.${Math.floor(Math.random() * 250)}.${(++n % 250) + 1}`
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

async function openHelp(page: Page): Promise<Locator> {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': freshIp() })
  await page.goto('/api/health')
  const out = await page.evaluate(async () => { const r = await fetch('/api/dev/seed?fixture=kit-food-truck', { method: 'POST' }); return { status: r.status, body: await r.json() as { siteId: string } } })
  expect(out.status).toBe(201)
  await page.goto(`/sites/${out.body.siteId}/edit`)
  const card = page.locator('[data-tour-step]')
  if (await card.waitFor({ state: 'visible', timeout: 2500 }).then(() => true, () => false)) { await page.keyboard.press('Escape'); await expect(card).toHaveCount(0) }
  if (isPhone(page)) {
    await page.getByRole('navigation', { name: 'Editor' }).getByRole('button', { name: 'Help' }).click()
    const sheet = page.locator('[role="dialog"][aria-label="help"]')
    await expect(sheet.getByRole('heading', { name: 'Help from Destiny' })).toBeVisible()
    return sheet
  }
  await page.getByRole('tab', { name: 'Help' }).click()
  return page.locator('aside[aria-label="Editing tools"] [role="tabpanel"]')
}

async function ask(help: Locator, q: string) {
  await help.getByLabel('Your question').fill(q)
  await help.getByRole('button', { name: 'Ask', exact: true }).click()
}

/** Voice switched on: the real answer, plus the listen token the server would sign. */
async function voiceOn(page: Page, speak: (route: Parameters<Parameters<Page['route']>[1]>[0]) => Promise<void>) {
  const spoken: string[] = []
  await page.route('**/api/ai/helper', async (route) => {
    const res = await route.fetch()
    const body = await res.json() as Record<string, unknown>
    await route.fulfill({ response: res, json: { ...body, speakToken: 't'.repeat(43) } })
  })
  await page.route('**/api/ai/helper/speak', async (route) => { spoken.push(String((route.request().postDataJSON() as { text: string }).text)); await speak(route) })
  return spoken
}

test('voice off: Destiny answers in writing, with no Listen button', async ({ page }) => {
  const help = await openHelp(page)
  await ask(help, 'How do I change a photo?')
  await expect(help.getByText(/Change photo/)).toBeVisible()
  await expect(help.getByRole('button', { name: 'Listen' })).toHaveCount(0)
  await expect(help.getByText('Read every answer aloud')).toHaveCount(0)
})

test('voice on: Listen plays her answer, and playing it again doesn’t fetch it again', async ({ page }, info) => {
  const spoken = await voiceOn(page, (route) => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: SILENT_MP3 }))
  const help = await openHelp(page)
  await ask(help, 'How do I change a photo?')
  const listen = help.getByRole('button', { name: 'Listen' })
  await expect(listen).toBeVisible()
  const box = await listen.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44) // a comfortable tap target on a phone
  await expect(help.getByText('Read every answer aloud')).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/destiny-voice-${info.project.name}.png` })
  await listen.click()
  await expect.poll(() => spoken.length).toBe(1)
  expect(spoken[0]).toMatch(/Change photo/)
  // The short clip ends and the button comes back; playing again uses the copy already fetched.
  await expect(help.getByRole('button', { name: 'Listen' })).toBeVisible()
  await help.getByRole('button', { name: /Listen|Stop/ }).click()
  await page.waitForTimeout(300)
  expect(spoken.length).toBe(1)
  await expect(help.getByRole('status')).toHaveCount(0)
})

test('voice on: when her voice is resting, the reason shows in plain words and the answer stays', async ({ page }) => {
  await voiceOn(page, (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Destiny’s voice is resting until tomorrow. Her written answers still work.' }) }))
  const help = await openHelp(page)
  await ask(help, 'How do I add a page?')
  await help.getByRole('button', { name: 'Listen' }).click()
  await expect(help.getByText('Destiny’s voice is resting until tomorrow. Her written answers still work.')).toBeVisible()
  await expect(help.getByRole('button', { name: 'Listen' })).toBeVisible()
})

test('voice on: "Read every answer aloud" speaks the next answer by itself and is remembered', async ({ page }) => {
  const spoken = await voiceOn(page, (route) => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: SILENT_MP3 }))
  const help = await openHelp(page)
  await ask(help, 'How do I add a page?')
  await help.getByLabel('Read every answer aloud').check()
  await ask(help, 'How do I change a photo?')
  await expect.poll(() => spoken.length).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('yakini.helper.speak'))).toBe('1')
  await help.getByLabel('Read every answer aloud').uncheck()
  expect(await page.evaluate(() => localStorage.getItem('yakini.helper.speak'))).toBeNull()
})
