import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * Destiny in Spanish (Help tab), at 390 and 1280. The browser is set to Spanish, so the tab starts
 * in Spanish with no pick made; the mic listens for Spanish; she answers a Spanish question in
 * Spanish and an English one in English; Listen asks for the answer's own language. Voice is
 * stood in (as in destiny-voice.spec.ts), so nothing is bought.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Editor tests need the local test-mode server')
test.use({ locale: 'es-US' })
const SHOTS = process.env.SHOTS_DIR
const SILENT_MP3 = Buffer.from('/+MYxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV', 'base64')

let n = 0
const freshIp = () => `198.18.${Math.floor(Math.random() * 250)}.${(++n % 250) + 1}`
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024

/** A stand-in browser speech-to-text that records the language it was asked to listen for. */
async function fakeMic(page: Page, heard: string) {
  await page.addInitScript((said) => {
    class Rec {
      lang = ''; interimResults = false; maxAlternatives = 1
      onresult: ((e: unknown) => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null
      start() { (window as unknown as { __micLangs: string[] }).__micLangs.push(this.lang); setTimeout(() => { this.onresult?.({ results: [[{ transcript: said }]] }); this.onend?.() }, 50) }
      stop() { this.onend?.() }
    }
    (window as unknown as { __micLangs: string[] }).__micLangs = []
    const w = window as unknown as { SpeechRecognition: unknown; webkitSpeechRecognition: unknown }
    w.SpeechRecognition = Rec
    w.webkitSpeechRecognition = Rec
  }, heard)
}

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
    await expect(sheet.getByRole('heading', { name: 'Ayuda de Destiny' })).toBeVisible()
    return sheet
  }
  await page.getByRole('tab', { name: 'Help' }).click()
  return page.locator('aside[aria-label="Editing tools"] [role="tabpanel"]')
}

async function voiceOn(page: Page) {
  const spoken: { text: string; lang?: string }[] = []
  let k = 0
  await page.route('**/api/ai/helper', async (route) => {
    const res = await route.fetch()
    const body = await res.json() as Record<string, unknown>
    // One token per answer, as the server signs each answer separately.
    await route.fulfill({ response: res, json: { ...body, speakToken: `${++k}`.padStart(43, 't') } })
  })
  await page.route('**/api/ai/helper/speak', async (route) => {
    spoken.push(route.request().postDataJSON() as { text: string; lang?: string })
    await route.fulfill({ status: 200, contentType: 'audio/mpeg', body: SILENT_MP3 })
  })
  return spoken
}

test('a Spanish browser gets the Help tab in Spanish, a Spanish answer, and Spanish voice', async ({ page }, info) => {
  const spoken = await voiceOn(page)
  const help = await openHelp(page)
  await expect(help.getByRole('heading', { name: 'Ayuda de Destiny' })).toBeVisible()
  await expect(help.getByRole('button', { name: 'Español' })).toHaveAttribute('aria-pressed', 'true')
  await help.getByLabel('Tu pregunta').fill('¿Cómo cambio una foto?')
  await help.getByRole('button', { name: 'Preguntar', exact: true }).click()
  await expect(help.getByText(/Toca la sección con la foto/)).toBeVisible()
  const listen = help.getByRole('button', { name: 'Escuchar' })
  await expect(listen).toBeVisible()
  expect((await listen.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(help.getByText('Leer cada respuesta en voz alta')).toBeVisible()
  await expect(help.getByRole('button', { name: 'Empezar el recorrido' })).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/destiny-es-${info.project.name}.png` })
  await listen.click()
  await expect.poll(() => spoken.length).toBe(1)
  expect(spoken[0]).toMatchObject({ lang: 'es' })
  expect(spoken[0].text).toMatch(/Toca la sección/)

  // She switches when the person does: an English question gets English, read in English.
  await help.getByLabel('Tu pregunta').fill('How do I hide a section?')
  await help.getByRole('button', { name: 'Preguntar', exact: true }).click()
  await expect(help.getByText(/use the arrows to move it/)).toBeVisible()
  await help.getByRole('button', { name: 'Escuchar' }).last().click()
  await expect.poll(() => spoken.length).toBe(2)
  expect(spoken[1]).toMatchObject({ lang: 'en' })
})

test('the mic listens for Spanish, and an asked-aloud answer is spoken in Spanish', async ({ page }, info) => {
  await fakeMic(page, 'cómo oculto una sección')
  const spoken = await voiceOn(page)
  const help = await openHelp(page)
  await help.getByRole('button', { name: 'Preguntar en voz alta' }).click()
  await expect(help.getByText(/Toca la sección y usa las flechas/)).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __micLangs: string[] }).__micLangs)).toEqual(['es-US'])
  await expect.poll(() => spoken.length).toBe(1)
  expect(spoken[0]).toMatchObject({ lang: 'es' })
  await expect(help.getByRole('status')).toHaveCount(0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/destiny-es-mic-${info.project.name}.png` })
})

test('English / Español switch: picking English changes the words and the mic, and is remembered', async ({ page }) => {
  await fakeMic(page, 'how do i change a photo')
  const help = await openHelp(page)
  await help.getByRole('button', { name: 'English' }).click()
  await expect(help.getByRole('heading', { name: 'Help from Destiny' })).toBeVisible()
  await expect(help.getByRole('button', { name: 'Ask', exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('yakini.studio.lang'))).toBe('en')
  await help.getByRole('button', { name: 'Ask out loud' }).click()
  await expect(help.getByText(/Change photo/)).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __micLangs: string[] }).__micLangs)).toEqual(['en-US'])
  await help.getByRole('button', { name: 'Español' }).click()
  await expect(help.getByRole('heading', { name: 'Ayuda de Destiny' })).toBeVisible()
})
