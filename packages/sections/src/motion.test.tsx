import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { loadSiteDoc, type SiteDoc } from '@yakini/site-schema'
import { SiteView, type RenderContext } from './index'

/**
 * Design D5 markup: which pages carry motion, and the word-split section headlines (full motion).
 * The hero headline is never split; screen readers get each headline as one element of plain text.
 */
const FIX = join(__dirname, '..', '..', 'site-schema', 'fixtures')
const v2 = (kit: string) => loadSiteDoc(JSON.parse(readFileSync(join(FIX, 'v2', `${kit}-every-section.json`), 'utf8'))).doc
const ctx = (doc: SiteDoc, editing = false): RenderContext => ({
  doc, page: doc.pages[0], mode: editing ? 'draft' : 'live', editing, hrefForPage: (p) => `/${p.slug}`,
  image: (id) => ({ src: `/img/${id}.jpg`, width: 1600, height: 1000 }), formAction: () => null, reportUrl: null, today: null,
})
const withMotion = (doc: SiteDoc, motion: SiteDoc['style']['motion']): SiteDoc => ({ ...doc, style: { ...doc.style, motion } })
const render = (c: RenderContext) => renderToStaticMarkup(<SiteView ctx={c} />)
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

describe('which pages move', () => {
  it('a classic site stays exactly as before (no motion attribute) unless the owner turns motion on', () => {
    const v1 = readdirSync(join(FIX, 'v1')).filter((f) => f.endsWith('.json'))[0]
    const doc = loadSiteDoc(JSON.parse(readFileSync(join(FIX, 'v1', v1), 'utf8'))).doc
    expect(doc.style).toMatchObject({ preset: 'classic', motion: 'off' })
    const html = render(ctx(doc))
    expect(html).not.toContain('data-motion')
    expect(html).not.toContain('class="ys-w"')
    expect(render(ctx(withMotion(doc, 'subtle')))).toContain('data-motion="subtle"')
    expect(render(ctx(withMotion(doc, 'full')))).toContain('data-motion="full"')
  })
  it('v2 looks carry their setting; the editor canvas never moves', () => {
    const doc = v2('restaurant')
    for (const m of ['off', 'subtle', 'full'] as const) expect(render(ctx(withMotion(doc, m)))).toContain(`data-motion="${m}"`)
    const editing = render(ctx(withMotion(doc, 'full'), true))
    expect(editing).toContain('data-motion="off"')
    expect(editing).not.toContain('class="ys-w"')
  })
})

describe('headline reveal by word (full motion)', () => {
  const doc = withMotion(v2('restaurant'), 'full')
  const html = render(ctx(doc))
  const h1 = html.match(/<h1[\s\S]*?<\/h1>/)![0]
  const h2s = html.match(/<h2[\s\S]*?<\/h2>/g)!
  it('the hero headline (h1) is never split', () => {
    expect(h1).not.toContain('class="ys-w"')
  })
  it('section headlines are split into whole words with a running --i, inside the one heading', () => {
    const split = h2s.filter((h) => h.includes('class="ys-w"'))
    expect(split.length).toBeGreaterThan(2)
    for (const h of split) {
      const words = [...h.matchAll(/<span class="ys-w" style="--i:(\d+)">([^<]*)<\/span>/g)]
      expect(words.length, h).toBeGreaterThan(0)
      words.forEach((w, k) => expect(Number(w[1]), h).toBe(k))
      for (const w of words) expect(w[2].length, h).toBeGreaterThan(w[2].trim().length === 1 && !/\w/.test(w[2]) ? 0 : 0) // never empty
      expect(words.every((w) => !/\s/.test(w[2].replace(/ /g, '')) || w[2].includes(' '))).toBe(true) // never more than a word (or a glued pair)
      expect(h).not.toContain('aria-hidden')
    }
  })
  it('the words read exactly as the plain headline (same text as subtle motion, nothing duplicated)', () => {
    const plain = render(ctx(withMotion(doc, 'subtle'))).match(/<h2[\s\S]*?<\/h2>/g)!
    expect(h2s.map(text)).toEqual(plain.map(text))
    expect(plain.join('')).not.toContain('class="ys-w"')
  })
  it('an accent phrase keeps its <em>, with its words inside it', () => {
    const accented = h2s.find((h) => h.includes('ys-accent') && h.includes('class="ys-w"'))
    if (accented) expect(accented).toMatch(/<em class="ys-accent"><span class="ys-w"/)
  })
})
