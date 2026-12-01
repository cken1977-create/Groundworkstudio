import { lintCopy } from '@yakini/ai'
import type { SiteDoc } from '@yakini/site-schema'
import { LICENSE_LABELS, exportFolderName, skippedReason, type ExportTier, type LicenseKind } from '@/lib/exports'
import { createZip, type ZipEntry } from './zip'

/**
 * Phase 6 "Download my site": what goes in the zip (docs/spec/phase-6.md). Pure: everything it
 * needs is passed in, so tests run it with no database, storage or network.
 *
 *   <name>-site/README.txt            what's inside, the brand colours, what was left out
 *   <name>-site/content/site.json     the site file (SiteDoc JSON): every word, page and setting
 *   <name>-site/content/photos.json   each photo in the download and its licence; ids left out
 *   <name>-site/photos/<file>         the photos the owner may take with them (redistributable only)
 *   full only:
 *   <name>-site/pages/*.html          every page as plain files that open with no internet
 *   <name>-site/website/...           a ready-to-host website folder: the renderer's pages + data
 *
 * Never in the zip: a password, key, token or setting value (R11), chat history, form messages,
 * visit data, or any photo not cleared to leave Yakini (licensing tracking).
 */
export type ExportAssetMeta = {
  id: string
  kind: 'logo' | 'image' | 'og'
  mime: string
  width: number | null
  height: number | null
  alt: string | null
  source: string
  licenseKind: LicenseKind
  licenseNote: string | null
  redistributable: boolean
}
export type ExportPhoto = { meta: ExportAssetMeta; bytes: Buffer }
export type ExportRenderer = {
  renderExport: (i: { doc: SiteDoc; pageId: string; canonicalHost: string; headline?: { css: string; bytes: number; displayOnly: string[] } | null; images: Readonly<Record<string, { file: string; width: number; height: number }>>; links: 'files' | 'paths' }) => string
  exportPageFile: (slug: string) => string
}
export type SiteAssetFiles = { css: string; fonts: { name: string; bytes: Buffer }[] }

export type BundleInput = {
  doc: SiteDoc
  siteId: string
  slug: string
  /** The zip's top folder (and file name); defaults to one made from the slug or business name. */
  folder?: string
  tier: ExportTier
  /** Which version this is: the published one (its number) or the current draft. */
  version: { kind: 'published'; number: number } | { kind: 'draft' }
  /** Where the site is live now, e.g. "mesa.yakini.digital" (used for page links' canonical address). */
  liveHost: string | null
  /** Every photo the tenant has, with licence details; only redistributable ones get bytes. */
  photos: readonly ExportPhoto[]
  /** Photos the site uses that may not leave Yakini (shown as ids and a reason only). */
  leftOut: readonly ExportAssetMeta[]
  /** Kit library photos the site uses (always left out). */
  librarySamples: readonly string[]
  /** Full only: the site stylesheet and the font files of the site's font pair. */
  siteAssets: SiteAssetFiles | null
  renderer: ExportRenderer | null
  headline: { css: string; bytes: number; displayOnly: string[] } | null
  generatedAt: Date
}

export type BundleResult = { zip: Buffer; files: number; photos: number; leftOut: number; folder: string; names: string[] }

const EXT: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' }
export const photoFile = (m: ExportAssetMeta) => `${m.kind === 'logo' ? 'logo' : 'photo'}-${m.id}.${EXT[m.mime] ?? 'bin'}`

/** Text we wrote for the owner must pass the same copy rules as every customer screen (R7, R8). */
function cleanNote(note: string | null): string | null {
  if (!note) return null
  const t = note.replace(/\s+/g, ' ').trim().slice(0, 300)
  return lintCopy(t).length ? null : t
}

const pairName = (p: string) => p.charAt(0).toUpperCase() + p.slice(1)
const day = (d: Date) => d.toISOString().slice(0, 10)

export function readmeText(i: BundleInput, photos: readonly ExportPhoto[], leftOut: number, logoIncluded: boolean): string {
  const c = i.doc.brand.colors
  const full = i.tier === 'full'
  const from = i.version.kind === 'published' ? `your published site (version ${i.version.number})` : 'your current draft (not published yet)'
  const lines = [
    `${i.doc.business.name}: your website download`,
    `Made ${day(i.generatedAt)} from ${from}.`,
    '',
    'WHAT IS INSIDE',
    '- content/site.json: every word, page, menu item, hour and setting of your site, in one file. Keep it safe: your site can be rebuilt from it.',
    `- content/photos.json: the ${photos.length} photo${photos.length === 1 ? '' : 's'} in this download and what you may do with each one.`,
    `- photos/: your photos${logoIncluded ? ' and your logo' : ''}.`,
    ...(full ? [
      '- pages/: your site as plain web pages. Open pages/index.html in any browser, even with no internet. Forms are switched off in this copy; they keep working on your live site.',
      '- website/: a ready-to-host copy of your site for a web developer. It runs on any host that runs Node.js 20 or newer. See website/README.txt.',
    ] : [
      '',
      'Ready-to-open pages and a ready-to-host website folder come with every Yakini plan. Choose a plan in your studio, then make a new download.',
    ]),
    '',
    'YOUR BRAND COLORS (exactly as stored; Yakini never changes them)',
    `- Primary:   ${c.primary}`,
    `- Secondary: ${c.secondary}`,
    `- Accent:    ${c.accent}`,
    `- Font style: ${pairName(i.doc.style.fontPair)}`,
    '',
  ]
  if (leftOut > 0) {
    lines.push(
      'PHOTOS LEFT OUT',
      `${leftOut} photo${leftOut === 1 ? '' : 's'} on your site ${leftOut === 1 ? 'is' : 'are'} not in this download. Photos from Yakini’s photo library, photos made for your site by Yakini, and photos taken from other places are licensed for your Yakini site only. content/photos.json lists them. Ask Yakini if you need any of them.`,
      '',
    )
  }
  if (!logoIncluded && i.doc.brand.logo) lines.push('Your logo is not in this download because it was not uploaded by you. Upload it in the editor and make a new download to include it.', '')
  lines.push(
    'GOOD TO KNOW',
    '- This download has no passwords, keys or account logins in it.',
    '- Your form messages and visit counts stay in your studio.',
    '- Your download link works for 24 hours. You can make a new one any time from your studio.',
    '',
  )
  return lines.join('\n')
}

function websiteReadme(i: BundleInput): string {
  return [
    `${i.doc.business.name}: ready-to-host website`,
    '',
    'This folder is a complete, standard Node.js web app with your pages, photos, fonts and site file.',
    'It needs no settings, keys or database.',
    '',
    'To run it on your computer:   npm install   then   npm run build   then   npm start',
    'Then open http://localhost:3000',
    '',
    'To host it: upload this folder to any host that runs Node.js 20 or newer, with the build command',
    '"npm run build" and the start command "npm start". Point your domain at that host.',
    '',
    'Where things are:',
    '- site/pages.json: each page of your site, ready to send to visitors.',
    '- site/site.json: your site file (the same as content/site.json one folder up).',
    '- public/assets/: your photos. public/_site-assets/: the stylesheet and fonts.',
    '',
    'Forms are switched off in this copy. Your contact details still show on every page.',
    'To change words or photos, edit your site in the Yakini studio and make a new download.',
    '',
  ].join('\n')
}

/** The ready-to-host website folder: pre-rendered pages served by a tiny app, plus the site file. */
function websiteFiles(i: BundleInput, pages: Record<string, string>, root: string): ZipEntry[] {
  const pkg = {
    name: root, version: '1.0.0', private: true,
    scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
    dependencies: { next: '16.4.6', react: '19.2.4', 'react-dom': '19.2.4' },
    engines: { node: '>=20' },
  }
  const route = [
    "import pages from '../../site/pages.json'",
    '',
    '// Every page of the site, rendered ahead of time. Photos, fonts and the stylesheet are in public/.',
    "const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' }",
    '',
    'export async function GET(_request, { params }) {',
    '  const { path = [] } = await params',
    "  const key = path.join('/')",
    '  const html = Object.prototype.hasOwnProperty.call(pages.pages, key) ? pages.pages[key] : null',
    '  if (html === null) return new Response(pages.notFound, { status: 404, headers: HEADERS })',
    '  return new Response(html, { headers: HEADERS })',
    '}',
    '',
  ].join('\n')
  const notFound = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page not found</title></head><body style="margin:0;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center"><main><h1 style="font-size:1.75rem;font-weight:600;margin:0">Page not found</h1><p><a href="/">Go to the home page</a></p></main></body></html>'
  const w = `${root}/website`
  return [
    { name: `${w}/README.txt`, data: websiteReadme(i) },
    { name: `${w}/package.json`, data: `${JSON.stringify(pkg, null, 2)}\n` },
    { name: `${w}/next.config.mjs`, data: "/** @type {import('next').NextConfig} */\nconst config = { poweredByHeader: false, reactStrictMode: true }\nexport default config\n" },
    { name: `${w}/.gitignore`, data: 'node_modules/\n.next/\n' },
    { name: `${w}/app/[[...path]]/route.js`, data: route },
    { name: `${w}/site/pages.json`, data: JSON.stringify({ pages, notFound }) },
    { name: `${w}/site/site.json`, data: `${JSON.stringify(i.doc, null, 2)}\n` },
  ]
}

export function buildSiteExport(i: BundleInput): BundleResult {
  const root = i.folder ?? exportFolderName(i.slug, i.doc.business.name)
  const entries: ZipEntry[] = []
  const photos = i.photos.filter((p) => p.meta.redistributable) // only cleared photos ever leave
  const leftOutIds = [...new Set([...i.leftOut.map((a) => a.id), ...i.librarySamples])]
  const logoId = i.doc.brand.logo?.assetId
  const logoIncluded = Boolean(logoId && photos.some((p) => p.meta.id === logoId))

  entries.push({ name: `${root}/README.txt`, data: readmeText(i, photos, leftOutIds.length, logoIncluded) })
  entries.push({ name: `${root}/content/site.json`, data: `${JSON.stringify(i.doc, null, 2)}\n` })
  entries.push({
    name: `${root}/content/photos.json`,
    data: `${JSON.stringify({
      photos: photos.map((p) => ({
        file: `photos/${photoFile(p.meta)}`, id: p.meta.id, kind: p.meta.kind === 'logo' ? 'logo' : 'photo',
        alt: p.meta.alt, width: p.meta.width, height: p.meta.height,
        license: { kind: p.meta.licenseKind, summary: LICENSE_LABELS[p.meta.licenseKind] ?? LICENSE_LABELS.unknown, note: cleanNote(p.meta.licenseNote) },
      })),
      leftOut: [
        ...i.leftOut.map((a) => ({ id: a.id, reason: skippedReason(a) })),
        ...i.librarySamples.filter((id) => !i.leftOut.some((a) => a.id === id)).map((id) => ({ id, reason: 'library' as const })),
      ],
    }, null, 2)}\n`,
  })
  for (const p of photos) entries.push({ name: `${root}/photos/${photoFile(p.meta)}`, data: p.bytes })

  if (i.tier === 'full') {
    if (!i.renderer || !i.siteAssets) throw new Error('full export needs the renderer and site assets')
    const images = Object.fromEntries(photos.filter((p) => p.meta.width && p.meta.height).map((p) => [p.meta.id, { file: photoFile(p.meta), width: p.meta.width!, height: p.meta.height! }]))
    // With no live address yet, pages carry no canonical or og:url tag (never a made-up address).
    const host = i.liveHost ?? 'unpublished.invalid'
    const fix = (html: string) => (i.liveHost ? html : html.replace(/<link rel="canonical" href="https:\/\/unpublished\.invalid[^"]*"\/?>/g, '').replace(/<meta property="og:url" content="https:\/\/unpublished\.invalid[^"]*"\/?>/g, '').replace(/<meta property="og:image" content="https:\/\/unpublished\.invalid[^"]*"\/?>/g, ''))
    const css = i.siteAssets.css.replace(/url\(\/_site-assets\/fonts\//g, 'url(fonts/')
    const pathPages: Record<string, string> = {}
    for (const page of i.doc.pages) {
      entries.push({ name: `${root}/pages/${i.renderer.exportPageFile(page.slug)}`, data: fix(i.renderer.renderExport({ doc: i.doc, pageId: page.id, canonicalHost: host, headline: i.headline, images, links: 'files' })) })
      pathPages[page.slug] = fix(i.renderer.renderExport({ doc: i.doc, pageId: page.id, canonicalHost: host, headline: i.headline, images, links: 'paths' }))
    }
    entries.push({ name: `${root}/pages/_site-assets/site.css`, data: css })
    for (const f of i.siteAssets.fonts) entries.push({ name: `${root}/pages/_site-assets/fonts/${f.name}`, data: f.bytes })
    entries.push(...websiteFiles(i, pathPages, root))
    entries.push({ name: `${root}/website/public/_site-assets/site.css`, data: css })
    for (const f of i.siteAssets.fonts) entries.push({ name: `${root}/website/public/_site-assets/fonts/${f.name}`, data: f.bytes })
    for (const p of photos) entries.push({ name: `${root}/website/public/assets/${photoFile(p.meta)}`, data: p.bytes })
  }
  const zip = createZip(entries, i.generatedAt)
  return { zip, files: entries.length, photos: photos.length, leftOut: leftOutIds.length, folder: root, names: entries.map((e) => e.name) }
}
