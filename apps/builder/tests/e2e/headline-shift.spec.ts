import { expect, test } from '@playwright/test'
import { RICH, fixtureUrl } from './design-fixtures'

/**
 * The inline headline font arrives after the size-matched fallback on some loads. At 390 the
 * tree-lawn hero used to lay out in two lines, then rewrap to three (a shift Lighthouse missed).
 * This holds the inline face back, lets the fallback paint, then delivers the face and requires
 * the hero's line count to stay put and the shift to stay within 0.02. Every rich kit, phone only.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs the local test-mode server')

for (const f of RICH) {
  test(`inline headline font does not rewrap the hero at 390: ${f.name}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone-390', 'The rewrap is the 390 measure')
    test.setTimeout(45_000)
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
      return { lines, loaded }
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
      return { lines, cls: w.__shifts.reduce((n, v) => n + v, 0) }
    }, faces)
    expect(after.lines, `${f.name} hero lines ${before.lines} then ${after.lines}`).toBe(before.lines)
    expect(after.cls, `${f.name} layout shift ${after.cls.toFixed(4)}`).toBeLessThanOrEqual(0.02)
  })
}
