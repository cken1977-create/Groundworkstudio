import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { designFixtures } from '@yakini/kits/design-fixtures'
import { loadSiteDoc, type SiteDoc } from '@yakini/site-schema'
import { headlineFont } from '@/lib/site/headline-font'
import { countLines, drawnRuns } from '@/lib/site/headline-hold'

/**
 * The clean look's phone headline hold (follow-up to PR 148): the box is held at the lines the
 * headline really takes with the site's own face, so short headlines leave no empty band and a
 * late face still cannot move anything. Browser checks at 390 and 412: tests/e2e/headline-hold.spec.ts.
 */
let out = ''
beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'site-assets-'))
  execFileSync(process.execPath, [join(__dirname, '..', '..', 'scripts', 'build-site-css.mjs')], { env: { ...process.env, SITE_ASSETS_OUT: out }, stdio: 'pipe' })
  process.env.SITE_ASSETS_DIR = out
}, 120_000)
afterAll(() => { delete process.env.SITE_ASSETS_DIR; rmSync(out, { recursive: true, force: true }) })

const doc = (name: string): SiteDoc => loadSiteDoc(structuredClone(designFixtures()[name])).doc
const withHeadline = (d: SiteDoc, headline: string): SiteDoc => {
  const c = structuredClone(d)
  const hero = c.pages[0].sections.find((s) => s.type === 'hero')!
  ;(hero.props as { headline: string }).headline = headline
  return c
}
const holdOf = (css: string, id: string) => Number(css.match(new RegExp(`#${id} \\.(?:ys-cine-headline|ys-display)\\{--ys-hold:(\\d)\\}`))?.[1] ?? NaN)

describe('measured hold', () => {
  it('cinematic clean heroes (tree-lawn, training school): 3, 2 and 1 lines', async () => {
    for (const name of ['tree-lawn-rich', 'training-school-rich']) {
      const d = doc(name)
      const hero = d.pages[0].sections.find((s) => s.type === 'hero')!
      expect(hero.variant).toBe('cinematic')
      for (const [h, n] of [['Healthy trees, *tidy yards.*', 3], ['Learn the trade. Start the career.', 3], ['Tree care, done well.', 2], ['Mow. Edge. Done.', 2], ['Done right.', 1]] as const) {
        const f = await headlineFont(withHeadline(d, h))
        expect(holdOf(f!.css, hero.id), `${name}: ${h}`).toBe(n)
      }
    }
  }, 120_000)
  it('the smaller clean hero (service): 2 and 1 lines', async () => {
    const d = doc('service-rich')
    const hero = d.pages[0].sections.find((s) => s.type === 'hero')!
    expect(hero.variant).not.toBe('cinematic')
    for (const [h, n] of [['Good work, done right.', 2], ['Tree care, done well.', 1], ['Done right.', 1]] as const) {
      expect(holdOf((await headlineFont(withHeadline(d, h)))!.css, hero.id), h).toBe(n)
    }
  }, 120_000)
  it('other looks get no hold (they have no phone hold rule)', async () => {
    for (const name of ['restaurant-rich', 'food-truck-rich', 'landlord-rich', 'real-estate-rich']) {
      expect((await headlineFont(doc(name)))!.css, name).not.toContain('--ys-hold')
    }
  }, 120_000)
})

describe('wrapping like the browser', () => {
  const w = (s: string) => [...s].length // one em per character, for clear arithmetic
  it('breaks at spaces and after hyphens, never at no-break spaces', () => {
    expect(countLines([{ text: 'aaa bbb ccc', italic: false }], 7, w)).toBe(2)
    expect(countLines([{ text: 'aaa bbb ccc', italic: false }], 7, w)).toBe(2)
    expect(countLines([{ text: 'aaa bbb ccc', italic: false }], 7, w)).toBe(1) // one unbreakable piece overflows on its own line
    expect(countLines([{ text: 'well-made goods', italic: false }], 6, w)).toBe(3)
  })
  it('the accent phrase is drawn with its own face and short words are glued', () => {
    const runs = drawnRuns('Pull up a chair, *we’ll handle the rest.*')
    expect(runs.map((r) => r.italic)).toEqual([false, true])
    expect(runs[1].text.replace(/\u00a0/g, ' ')).toBe('we’ll handle the rest.')
    expect(runs[0].text).toContain('a\u00a0chair') // "a" is kept with the next word, as on the page
    expect(drawnRuns('No accent here')).toEqual([{ text: 'No accent here', italic: false }])
  })
})
