import { expect, test, type Page } from '@playwright/test'

/**
 * Clean phone headline hold (follow-up to PR 148), on the published renderer at 390 and 412
 * (Lighthouse's phone). The headline box is held at the lines the headline really takes:
 * - no empty band under short headlines (1, 2 or 3 lines),
 * - the held box matches the drawn lines,
 * - nothing shifts while the page loads (several fresh loads each, as the late-face race was
 *   intermittent).
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs the local test-mode server')

const CASES: { kit: string; headline: string; lines: number }[] = [
  { kit: 'tree-lawn-rich', headline: 'Healthy trees, *tidy yards.*', lines: 3 },
  { kit: 'tree-lawn-rich', headline: 'Tree care, done well.', lines: 2 },
  { kit: 'tree-lawn-rich', headline: 'Done right.', lines: 1 },
  { kit: 'training-school-rich', headline: 'Learn the trade. Start the career.', lines: 3 },
  { kit: 'training-school-rich', headline: 'Mow. Edge. Done.', lines: 2 },
  { kit: 'training-school-rich', headline: 'Done right.', lines: 1 },
  { kit: 'service-rich', headline: 'Good work, done right.', lines: 2 },
  { kit: 'service-rich', headline: 'Done right.', lines: 1 },
]

async function measure(page: Page) {
  return page.evaluate(() => {
    const h = document.querySelector('main h1') as HTMLElement
    const r = document.createRange(); r.selectNodeContents(h)
    const rects = [...r.getClientRects()]
    const lines = new Set(rects.map((x) => Math.round(x.top))).size
    const box = h.getBoundingClientRect()
    const lh = parseFloat(getComputedStyle(h).lineHeight)
    return { lines, lh, emptyBelow: box.bottom - Math.max(...rects.map((x) => x.bottom)), boxLines: Math.round(box.height / lh), hold: getComputedStyle(h).getPropertyValue('--ys-hold').trim() }
  })
}

for (const width of [390, 412]) {
  test.describe(`clean headline hold at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 823 } })
    for (const c of CASES) {
      test(`${c.kit}: ${c.lines} line${c.lines === 1 ? '' : 's'} (“${c.headline.replace(/\*/g, '')}”)`, async ({ page }, info) => {
        test.skip(info.project.name !== 'desktop-1280', 'sets its own phone viewports')
        const url = `/dev-site/${c.kit}?headline=${encodeURIComponent(c.headline)}`
        for (let i = 0; i < 4; i++) {
          await page.goto(url)
          await page.waitForLoadState('load'); await page.waitForTimeout(250)
          const cls = await page.evaluate(() => new Promise<number>((res) => { let t = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number }[]) t += e.value }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => res(t), 100) }))
          expect(cls, `load ${i + 1}: layout shift`).toBeLessThanOrEqual(0.02)
        }
        const m = await measure(page)
        expect(m.lines, 'drawn lines').toBe(c.lines)
        expect(m.hold, 'measured hold').toBe(String(c.lines))
        expect(m.boxLines, 'box held at the drawn lines').toBe(c.lines)
        // No empty band: the box ends with the text (less than a quarter line of slack).
        expect(m.emptyBelow, 'empty band under the headline').toBeLessThan(m.lh * 0.25)
      })
    }
  })
}
