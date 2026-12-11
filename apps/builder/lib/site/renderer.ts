import 'server-only'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { SiteDoc } from '@yakini/site-schema'
import type { AssetMetaMap } from '@/lib/images/resolve'

/**
 * Loads the standalone published-page renderer (.site-renderer/render.cjs, built by
 * scripts/build-site-renderer.mjs) at runtime. It isn't part of the Next.js bundle on purpose: it
 * carries its own React and react-dom/server, which App Router code may not import.
 */
export type SiteIsland = { src: string }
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
  headline?: HeadlineFont | null
  assets?: AssetMetaMap
}
export type HeadlineFont = { css: string; bytes: number; displayOnly: string[] }
type Renderer = {
  headlineFont: (doc: SiteDoc) => Promise<HeadlineFont | null>
  renderPublished: (i: PublishedInput) => string
  neutralHtml: (title: string, note: string) => string
  renderExport: (i: { doc: SiteDoc; pageId: string; canonicalHost: string; headline?: HeadlineFont | null; images: Readonly<Record<string, { file: string; width: number; height: number }>>; links: 'files' | 'paths' }) => string
  exportPageFile: (slug: string) => string
  renderStatic: (i: { doc: SiteDoc; pageId: string; canonicalHost: string | null; indexable: boolean; images: Readonly<Record<string, { src: string; width: number; height: number }>>; headline?: HeadlineFont | null }) => string
  renderFixturePage: (i: { doc: SiteDoc; pageId: string; mode: 'live' | 'draft'; base: string; headline?: HeadlineFont | null; nonce?: string | null }) => string
}

let loaded: Renderer | null = null
export function siteRenderer(): Renderer {
  if (!loaded) {
    const file = join(process.cwd(), '.site-renderer', 'render.cjs')
    loaded = createRequire(join(process.cwd(), 'package.json'))(file) as Renderer
  }
  return loaded
}
