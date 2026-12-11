import type { SiteDoc } from '@yakini/site-schema'
import { neutralHtml, publishedPageHtml, type SiteIsland } from './html'
import { draftImage } from '@/lib/draft/preview'
import type { RenderContext } from '@yakini/sections'
import { imageOptions, type AssetMetaMap } from '@/lib/images/resolve'
import { liveContext, thanksPage } from './live'
import { headlineFont, type HeadlineFont } from './headline-font'

/**
 * Entry point of the standalone published-page renderer (scripts/build-site-renderer.mjs bundles
 * it, with its own React, into .site-renderer/render.cjs). Next.js doesn't allow react-dom/server in
 * App Router code, and published pages must ship no framework JavaScript, so the renderer route
 * loads this bundle at runtime. Pure: plain data in, an HTML string out.
 */
export type PublishedInput = {
  doc: SiteDoc
  pageId: string | null
  thanks: { formKey: string | null } | null
  siteId: string
  reportUrl: string | null
  formStamp: string | null
  canonicalHost: string
  indexable: boolean
  islands?: SiteIsland[]
  nonce?: string | null
  /** From headlineFont(doc), awaited by the route first. */
  headline?: HeadlineFont | null
  /** Design D4: stored photos' sizes, copies, placeholders and focus points (cached per version by the route). */
  assets?: AssetMetaMap
}

export { headlineFont }

export function renderPublished(i: PublishedInput): string {
  const page = i.thanks ? thanksPage(i.doc, i.thanks.formKey) : i.doc.pages.find((p) => p.id === i.pageId)
  if (!page) throw new Error('page not found')
  const ctx = liveContext(i.doc, page, { siteId: i.siteId, reportUrl: i.reportUrl, formStamp: i.formStamp, forms: true, assets: i.assets })
  return publishedPageHtml({ doc: i.doc, page, ctx, canonicalHost: i.canonicalHost, indexable: i.indexable, thanks: Boolean(i.thanks), islands: i.islands, nonce: i.nonce, headline: i.headline })
}

export { neutralHtml }

/**
 * Phase 6 "Download my site": a page rendered for the owner's download (mode 'export': no "Site by
 * Yakini" or Report link, no forms posting anywhere, no image preloads). `links: 'files'` makes
 * pages that open straight from the unzipped folder (pages/index.html, pages/menu.html, photos/...);
 * `links: 'paths'` makes the pages of the ready-to-host website folder (/, /menu, /assets/...).
 * Only photos in `images` are drawn; every other photo is left out of the page.
 */
export type ExportImage = { file: string; width: number; height: number }
export function exportPageFile(slug: string): string {
  if (!slug) return 'index.html'
  return slug === 'index' ? 'index-page.html' : `${slug}.html`
}
export function renderExport(i: {
  doc: SiteDoc; pageId: string; canonicalHost: string; headline?: HeadlineFont | null
  images: Readonly<Record<string, ExportImage>>; links: 'files' | 'paths'
}): string {
  const page = i.doc.pages.find((p) => p.id === i.pageId)
  if (!page) throw new Error('page not found')
  const base = i.links === 'files' ? '' : '/'
  // Plain files: pages/ sits next to photos/, so the photos are one folder up.
  const photos = i.links === 'files' ? '../photos/' : '/assets/'
  const ctx: RenderContext = {
    doc: i.doc, page, mode: 'export',
    hrefForPage: (p) => (i.links === 'files' ? exportPageFile(p.slug) : p.slug ? `/${p.slug}` : '/'),
    image: (id) => { const f = i.images[id]; return f ? { src: `${photos}${f.file}`, width: f.width, height: f.height } : null },
    formAction: () => null,
    formStamp: null,
    reportUrl: null,
    today: null,
  }
  const html = publishedPageHtml({ doc: i.doc, page, ctx, canonicalHost: i.canonicalHost, indexable: i.links === 'paths', thanks: false, headline: i.headline })
  // The stylesheet and fonts travel inside the download, next to the pages.
  return html.replace(/(["(])\/_site-assets\/site\.css\?v=[A-Za-z0-9_-]*/g, `$1${base}_site-assets/site.css`).replace(/(["(])\/_site-assets\//g, `$1${base}_site-assets/`)
}

/**
 * Test mode only (the /dev-site route): a fixture rendered exactly like a published page, so the
 * design gallery, axe and Lighthouse measure what visitors get. `draft` renders the visitor
 * preview of a draft (same renderer, draft mode).
 */
const FALLBACK_IMAGE = '7a1e0000-0000-4000-8000-000000000101'
export function renderFixturePage(i: { doc: SiteDoc; pageId: string; mode: 'live' | 'draft'; base: string; headline?: HeadlineFont | null; nonce?: string | null }): string {
  const page = i.doc.pages.find((p) => p.id === i.pageId)
  if (!page) throw new Error('page not found')
  const q = i.mode === 'draft' ? '?mode=draft' : ''
  const ctx: RenderContext = {
    doc: i.doc, page, mode: i.mode,
    hrefForPage: (p) => `${i.base}${p.slug ? `/${p.slug}` : ''}${q}`,
    image: (id) => draftImage('fixture', id, new Set(), undefined, imageOptions(i.doc)) ?? draftImage('fixture', FALLBACK_IMAGE, new Set(), undefined, imageOptions(i.doc)),
    formAction: (key) => (i.mode === 'live' ? `/api/forms/${key}` : null),
    reportUrl: i.mode === 'live' ? '/report' : null,
    today: null,
  }
  return publishedPageHtml({ doc: i.doc, page, ctx, canonicalHost: 'localhost', indexable: false, thanks: false, headline: i.headline, nonce: i.nonce })
}

/**
 * A site served as plain files from its own static host (lib/tenant): the published look (mode
 * 'live', so the "Site by Yakini" credit stays) with forms switched off and no Report link, since
 * there is no studio behind these pages. Photos come only from `images` (asset id -> served file).
 * `indexable: false` writes noindex on every page and leaves out canonical and og:url tags (a
 * pre-launch preview never carries an address of its own). Pure: data in, an HTML string out.
 */
export type StaticImage = { src: string; width: number; height: number }
const UNPUBLISHED_HOST = 'unpublished.invalid'
export function renderStatic(i: {
  doc: SiteDoc; pageId: string; canonicalHost: string | null; indexable: boolean
  images: Readonly<Record<string, StaticImage>>; headline?: HeadlineFont | null
}): string {
  const page = i.doc.pages.find((p) => p.id === i.pageId)
  if (!page) throw new Error('page not found')
  const ctx: RenderContext = {
    doc: i.doc, page, mode: 'live',
    hrefForPage: (p) => (p.slug ? `/${p.slug}` : '/'),
    image: (id) => i.images[id] ?? null,
    formAction: () => null,
    formStamp: null,
    reportUrl: null,
    today: null,
  }
  const indexable = i.indexable && i.canonicalHost !== null
  const html = publishedPageHtml({ doc: i.doc, page, ctx, canonicalHost: i.canonicalHost ?? UNPUBLISHED_HOST, indexable, thanks: false, headline: i.headline })
  if (i.canonicalHost !== null) return html
  const own = new RegExp(`<(link rel="canonical" href|meta property="og:(?:url|image)" content)="https://${UNPUBLISHED_HOST.replace('.', '\\.')}[^"]*"/?>`, 'g')
  return html.replace(own, '')
}
