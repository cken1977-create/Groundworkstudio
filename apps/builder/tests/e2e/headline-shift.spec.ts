import { expect, test } from '@playwright/test'
import { RICH, fixtureUrl } from './design-fixtures'

/**
 * The inline headline font arrives after the stand-in on some loads. Lighthouse's phone is 412
 * wide (not 390): there the clean stand-in was a hair wider than the inline face, so the hero
 * painted three lines and then collapsed to two, and the buttons jumped (CLS 0.037). This holds
 * the inline face back at 390 and at that 412, then delivers it. The hero's line count, its box,
 * and the buttons must stay put, and the shift must stay within 0.02. Every rich kit.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs the local test-mode server')

const WIDTHS = [
  { width: 390, height: 844, deviceScaleFactor: 3 },
  { width: 412, height: 823, deviceScaleFactor: 1.75 },
] as const

for (const f of RICH) {
  test(`inline headline font does not rewrap the hero at 390 or 412: ${f.name}`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'phone-390', 'Phone widths only; the project viewport is set per check')
    test.setTimeout(90_000)
    for (const viewport of WIDTHS) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.deviceScaleFactor, baseURL: info.project.use.baseURL })
      const page = await context.newPage()
      await page.addInitScript(() => {
        const w = window as unknown as { __shifts: number[] }
        w.__shifts = []
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & { hadRecentInput: boolean; value: number })[]) {
            if (!e.hadRecentInput) w.__shifts.push(e.value)
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })
      const faces: string[] = []
      await page.route(`**/dev-site/${f.name}`, async (route) => {
        const res = await route.fetch()
        const body = (await res.text()).replace(/@font-face\{font-family:'YS Headline';[^}]*\}/g, (rule) => {
          faces.push(rule)
          return ''
        })
        const headers = { ...res.headers() }
        delete headers['content-encoding']
        delete headers['content-length']
        await route.fulfill({ status: res.status(), headers, body })
      })
      await page.goto(fixtureUrl(f.name, '', 'live'), { waitUntil: 'networkidle' })
      expect(faces.length, 'inline headline face present to hold back').toBeGreaterThan(0)
      const before = await page.evaluate(async () => {
        await document.fonts.ready
        const loaded = [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'YS Headline' && face.status === 'loaded')
        const w = window as unknown as { __shifts: number[] }
        w.__shifts = []
        const h = document.querySelector('#hero h1') ?? document.querySelector('main h1')
        const range = document.createRange()
        if (h) range.selectNodeContents(h)
        const lines = h ? new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size : 0
        const actions = document.querySelector('#hero .ys-actions')
        return {
          lines,
          loaded,
          box: h ? Math.round(h.getBoundingClientRect().height) : 0,
          actionsTop: actions ? Math.round(actions.getBoundingClientRect().top) : null,
        }
      })
      expect(before.loaded, 'fallback paints before the inline face').toBe(false)
      expect(before.lines, 'hero has lines').toBeGreaterThan(0)
      const after = await page.evaluate(async (rules) => {
        for (const rule of rules) {
          const src = rule.match(/url\((data:font\/woff2;base64,[^)]+)\)/)?.[1]
          if (!src) continue
          const face = new FontFace('YS Headline', `url(${src})`, { weight: '1 1000', display: 'block', style: rule.includes('italic') ? 'italic' : 'normal' })
          document.fonts.add(face)
          await face.load()
        }
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const w = window as unknown as { __shifts: number[] }
        const h = document.querySelector('#hero h1') ?? document.querySelector('main h1')
        const range = document.createRange()
        if (h) range.selectNodeContents(h)
        const lines = h ? new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size : 0
        const actions = document.querySelector('#hero .ys-actions')
        return {
          lines,
          box: h ? Math.round(h.getBoundingClientRect().height) : 0,
          actionsTop: actions ? Math.round(actions.getBoundingClientRect().top) : null,
          cls: w.__shifts.reduce((n, v) => n + v, 0),
        }
      }, faces)
      expect(after.lines, `${f.name} @${viewport.width} hero lines ${before.lines} then ${after.lines}`).toBe(before.lines)
      expect(after.box, `${f.name} @${viewport.width} headline box`).toBe(before.box)
      expect(after.actionsTop, `${f.name} @${viewport.width} buttons`).toBe(before.actionsTop)
      expect(after.cls, `${f.name} @${viewport.width} layout shift ${after.cls.toFixed(4)}`).toBeLessThanOrEqual(0.02)
      await context.close()
      }
  })
}
