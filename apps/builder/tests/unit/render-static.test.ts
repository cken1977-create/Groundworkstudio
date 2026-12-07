import { describe, expect, it } from 'vitest'
import { designFixtures } from '@yakini/kits/design-fixtures'
import { loadSiteDoc } from '@yakini/site-schema'
import { renderStatic } from '@/lib/site/render-entry'

/**
 * renderStatic: pages for a site served as plain files from its own static host (lib/tenant).
 * Before launch there is no address: noindex everywhere and no canonical or og:url tag.
 */
const doc = loadSiteDoc(structuredClone(Object.values(designFixtures())[0])).doc
const pageId = doc.pages[0].id
const base = { doc, pageId, images: {} }

describe('renderStatic', () => {
  it('without an address: noindex, no canonical, no og:url or og:image pointing at a placeholder host', () => {
    const html = renderStatic({ ...base, canonicalHost: null, indexable: false })
    expect(html).toMatch(/<meta name="robots" content="noindex/)
    expect(html).not.toMatch(/rel="canonical"|property="og:url"|property="og:image"|unpublished\.invalid/)
  })
  it('an address alone does not make it indexable', () => {
    const html = renderStatic({ ...base, canonicalHost: 'example.test', indexable: false })
    expect(html).toMatch(/<meta name="robots" content="noindex/)
  })
  it('with an address and indexing on: indexable with a canonical tag', () => {
    const html = renderStatic({ ...base, canonicalHost: 'example.test', indexable: true })
    expect(html).not.toMatch(/content="noindex/)
    expect(html).toMatch(/rel="canonical" href="https:\/\/example\.test/)
  })
  it('keeps the credit, posts no forms and has no report link or framework script', () => {
    for (const p of doc.pages) {
      const html = renderStatic({ ...base, pageId: p.id, canonicalHost: null, indexable: false })
      expect(html).not.toMatch(/<form\b[^>]*action="[^"]/)
      expect(html).not.toMatch(/\/report\?/)
      expect(html).not.toMatch(/_next\/|__next/)
    }
    expect(renderStatic({ ...base, canonicalHost: null, indexable: false })).toMatch(/Site by Yakini/)
  })
  it('refuses an unknown page', () => {
    expect(() => renderStatic({ ...base, pageId: 'nope', canonicalHost: null, indexable: false })).toThrow()
  })
})
