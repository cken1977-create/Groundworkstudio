import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DESIGN_FIXTURES, V1_FIXTURES } from './design-fixtures'

/**
 * Design D5 motion, in a real browser (CSS only; published pages ship no JavaScript).
 * - First frame: anything inside the first screen is fully visible (opacity 1, no offset, no clip),
 *   on every page of every design fixture, on subtle and full motion. The hero is never revealed.
 * - Reduced motion and JavaScript off: scrolling the whole page, nothing is ever hidden or offset.
 * - Motion does happen further down (full), the header turns glass after 80px, hover = focus.
 * - Scrolling causes no layout shift. Classic sites carry no motion unless the owner opts in.
 * - MOTION_VIDEO=1: a scrolling video of each look at 1440 (the design job uploads them).
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs the local test-mode server')

const url = (name: string, slug: string, motion?: string) => `/dev-site/${name}${slug ? `/${slug}` : ''}${motion ? `?motion=${motion}` : ''}`

/** Elements in main that motion animates and that are not fully shown: faded, offset or clipped. Only those inside the first screen unless all=true. */
async function hidden(page: Page, all = false): Promise<string[]> {
  return page.evaluate((all) => {
    const vh = innerHeight, out: string[] = []
    for (const el of document.querySelectorAll('main *')) {
      const r = el.getBoundingClientRect()
      if (r.height === 0 || r.width === 0) continue
      if (!all && (r.top >= vh || r.bottom <= 0)) continue
      if (all && (r.top >= vh || r.bottom <= 0)) continue
      // Only what motion animates (static design opacity, e.g. a 0.9 note, is not motion).
      if (el.getAnimations().length === 0 && !el.closest('[style*="--i"]')) continue
      const cs = getComputedStyle(el)
      const t = cs.translate === 'none' || /^0px( 0px)?$/.test(cs.translate)
      const c = cs.clipPath === 'none' || /^inset\((0(px|%)? ?)+\)$/.test(cs.clipPath)
      if (Number(cs.opacity) < 0.999 || !t || !c) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} top=${Math.round(r.top)} op=${cs.opacity} tr=${cs.translate} clip=${cs.clipPath}`)
    }
    return out
  }, all)
}

test.describe('first frame: the first screen is always fully visible', () => {
  for (const f of DESIGN_FIXTURES) {
    test(`${f.name}`, async ({ page }) => {
      test.setTimeout(120_000)
      for (const motion of ['subtle', 'full']) for (const slug of f.slugs) {
        await page.goto(url(f.name, slug, motion))
        expect(await hidden(page), `${f.name}/${slug} ${motion}`).toEqual([])
        // The LCP candidates: hero headline and hero image are shown whole.
        const hero = await page.evaluate(() => {
          const first = document.querySelector('main > .ys-slot:first-child')
          const items = [...(first?.querySelectorAll('h1, img') ?? [])]
          return items.map((el) => { const cs = getComputedStyle(el); return { op: cs.opacity, clip: cs.clipPath, words: el.querySelectorAll('.ys-w').length } })
        })
        for (const h of hero) expect(h, `${f.name}/${slug}`).toEqual({ op: '1', clip: 'none', words: 0 })
      }
    })
  }
})

async function scrollThrough(page: Page, check: (y: number) => Promise<void>) {
  const H = await page.evaluate(() => document.documentElement.scrollHeight)
  const vh = page.viewportSize()!.height
  for (let y = 0; y <= H; y += Math.round(vh * 0.6)) {
    await page.evaluate((y) => scrollTo(0, y), y)
    await page.waitForTimeout(60)
    await check(y)
  }
}

const LOOKS: { look: string; name: string }[] = [
  { look: 'signature', name: 'restaurant-rich' }, { look: 'editorial', name: 'real-estate-rich' },
  { look: 'poster', name: 'food-truck-rich' }, { look: 'craft', name: 'landlord-rich' }, { look: 'clean', name: 'tree-lawn-rich' },
]

test.describe('reduced motion and JavaScript off: nothing hidden or offset anywhere on the page', () => {
  for (const { look, name } of LOOKS) {
    test(`${look}: reduced motion`, async ({ browser }) => {
      const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })
      const page = await ctx.newPage()
      await page.goto(url(name, '', 'full'))
      await scrollThrough(page, async (y) => expect(await hidden(page, true), `${look} y=${y}`).toEqual([]))
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
      await ctx.close()
    })
    test(`${look}: JavaScript off (full motion still all readable once scrolled to)`, async ({ browser }) => {
      const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
      const page = await ctx.newPage()
      await page.goto(url(name, '', 'full'))
      // Without JavaScript the page still works; the CSS reveals finish as content scrolls in, and the
      // whole page is visible at once in a full-height view.
      await page.setViewportSize({ width: 390, height: await page.evaluate(() => document.documentElement.scrollHeight) })
      expect(await hidden(page, true), look).toEqual([])
      await ctx.close()
    })
  }
})

test.describe('motion happens where it should', () => {
  test('full: later sections reveal as they enter; the header turns glass after 80px', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'one viewport is enough')
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(url('food-truck-rich', '', 'full'))
    const bg0 = await page.locator('.ys-header').evaluate((e) => getComputedStyle(e).backgroundColor)
    let sawReveal = false
    await scrollThrough(page, async () => { if ((await hidden(page)).length) sawReveal = true })
    expect(sawReveal).toBe(true)
    await page.evaluate(() => scrollTo(0, 200))
    await page.waitForTimeout(60)
    const bg1 = await page.locator('.ys-header').evaluate((e) => getComputedStyle(e).backgroundColor)
    expect(bg1).not.toBe(bg0)
  })
  test('full: section headlines reveal word by word, read as one heading', async ({ page }) => {
    await page.goto(url('restaurant-rich', '', 'full'))
    const h2 = page.locator('main h2:has(.ys-w)').first()
    await expect(h2).toBeAttached()
    const text = await h2.innerText()
    expect(text.split(/\s+/).length).toBeGreaterThan(1)
    await expect(page.getByRole('heading', { level: 2, name: text.replace(/\s+/g, ' ').trim() })).toBeAttached()
  })
  test('hover and keyboard focus give the call to action the same glow', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1280', 'hover needs a pointer')
    await page.goto(url('restaurant-rich', '', 'full'))
    const cta = page.locator('main .ys-btn-primary').first()
    await cta.hover(); await page.waitForTimeout(300)
    const hover = await cta.evaluate((e) => getComputedStyle(e).boxShadow)
    await page.mouse.move(0, 0); await page.waitForTimeout(300)
    const rest = await cta.evaluate((e) => getComputedStyle(e).boxShadow)
    await cta.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await page.waitForTimeout(300)
    const focus = await cta.evaluate((e) => getComputedStyle(e).boxShadow)
    expect(hover).not.toBe(rest)
    expect(focus).toBe(hover)
  })
  test('scrolling a full-motion page causes no layout shift', async ({ page }) => {
    for (const { name } of LOOKS) {
      await page.goto(url(name, '', 'full'))
      // Only shifts caused while scrolling (motion): start watching once the page has settled.
      await page.waitForLoadState('load'); await page.waitForTimeout(500)
      await page.evaluate(() => { (window as unknown as { cls: number }).cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number }[]) (window as unknown as { cls: number }).cls += e.value }).observe({ type: 'layout-shift' }) })
      await scrollThrough(page, async () => {})
      expect(await page.evaluate(() => (window as unknown as { cls: number }).cls), name).toBeLessThanOrEqual(0.02)
    }
  })
  test('classic sites have no motion at all unless the owner turns it on', async ({ page }) => {
    for (const f of V1_FIXTURES) {
      await page.goto(url(f.name, ''))
      expect(await page.locator('.ys-site').getAttribute('data-motion'), f.name).toBeNull()
      await scrollThrough(page, async () => {})
      expect(await page.evaluate(() => document.getAnimations().length), f.name).toBe(0)
    }
    await page.goto(url(V1_FIXTURES[0].name, '', 'subtle'))
    expect(await page.locator('.ys-site').getAttribute('data-motion')).toBe('subtle')
  })
})

test.describe('screen recordings (MOTION_VIDEO=1)', () => {
  test.skip(!process.env.MOTION_VIDEO, 'only when recording')
  for (const { look, name } of [...LOOKS, { look: 'classic-opted-in', name: 'food-truck-every-section' }]) {
    test(`${look} at 1440, full motion`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop-1280', 'one recording per look')
      test.setTimeout(120_000)
      const dir = process.env.MOTION_VIDEO_DIR ?? 'test-results/motion-videos'
      mkdirSync(dir, { recursive: true })
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir, size: { width: 1440, height: 900 } } })
      const page = await ctx.newPage()
      await page.goto(url(name, '', 'full'))
      await page.waitForTimeout(800)
      const H = await page.evaluate(() => document.documentElement.scrollHeight)
      for (let y = 0; y <= H; y += 24) { await page.mouse.wheel(0, 24); await page.waitForTimeout(16) }
      await page.waitForTimeout(500)
      const video = page.video()!
      await ctx.close()
      await video.saveAs(join(dir, `${look}-1440.webm`))
      await video.delete()
    })
  }
})
