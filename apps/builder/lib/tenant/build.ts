import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import sharp from 'sharp'
import { loadSiteDoc, validateNewDoc, type SiteDoc } from '@yakini/site-schema'
import { siteAssetFiles } from '@/lib/site/asset-files'
import type { HeadlineFont } from '@/lib/site/headline-font'
import type { TenantBuildOptions, TenantDefinition } from './types'

/**
 * Builds a tenant's website folder: a ready-to-host Node app (the same shape as the "Download my
 * site" website folder) with every page rendered ahead of time by the published-page renderer, the
 * site's stylesheet, fonts and photos, and the site file. Output is deterministic: the same
 * definition, photos and renderer give the same bytes, so a test can prove the committed folder is
 * current. Pure apart from reading the tenant's photo files and the built renderer and stylesheet
 * (`npm run build:site`).
 */
export type TenantFiles = Map<string, Buffer | string>

type Renderer = {
  headlineFont: (doc: SiteDoc) => Promise<HeadlineFont | null>
  renderStatic: (i: { doc: SiteDoc; pageId: string; canonicalHost: string | null; indexable: boolean; images: Record<string, { src: string; width: number; height: number }>; headline?: HeadlineFont | null }) => string
}

export function loadRenderer(cwd = process.cwd()): Renderer {
  const file = join(cwd, '.site-renderer', 'render.cjs')
  if (!existsSync(file)) throw new Error('The site renderer is not built. Run: npm run build:site')
  return createRequire(join(cwd, 'package.json'))(file) as Renderer
}

/** A stable asset id for a tenant photo: the same slug and photo name always give the same id. */
export function tenantAssetId(slug: string, photoId: string): string {
  const h = createHash('sha1').update(`yakini-tenant:${slug}:${photoId}`).digest()
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = h.subarray(0, 16).toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`
}

const stable = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`

export async function buildTenantFiles(t: TenantDefinition, o: TenantBuildOptions, renderer: Renderer = loadRenderer()): Promise<{ files: TenantFiles; doc: SiteDoc; pages: string[]; photos: { id: string; file: string; width: number; height: number; placeholder: boolean }[] }> {
  const assetIdFor = (id: string) => tenantAssetId(t.slug, id)
  const checked = validateNewDoc(t.doc(assetIdFor))
  if (!checked.ok) throw new Error(`The ${t.slug} site file is not valid:\n${checked.issues.join('\n')}`)
  // Read it back the way every reader does, so what we render is what the studio would load.
  const doc = loadSiteDoc(JSON.parse(JSON.stringify(checked.doc))).doc

  const files: TenantFiles = new Map()
  const images: Record<string, { src: string; width: number; height: number }> = {}
  const photos: { id: string; file: string; width: number; height: number; placeholder: boolean }[] = []
  for (const p of [...t.photos].sort((a, b) => a.id.localeCompare(b.id))) {
    const path = join(t.photosDir, p.file)
    if (!existsSync(path)) throw new Error(`Photo file missing: ${p.file}`)
    const bytes = readFileSync(path)
    const meta = await sharp(bytes).metadata()
    if (!meta.width || !meta.height) throw new Error(`Cannot read the size of ${p.file}`)
    const name = `${p.id}${extname(p.file)}`
    files.set(`public/assets/${name}`, bytes)
    images[assetIdFor(p.id)] = { src: `/assets/${name}`, width: meta.width, height: meta.height }
    photos.push({ id: p.id, file: name, width: meta.width, height: meta.height, placeholder: p.placeholder })
  }

  const assets = siteAssetFiles(doc.style.fontPair)
  const cssV = createHash('sha256').update(assets.css).digest('hex').slice(0, 12)
  files.set('public/_site-assets/site.css', assets.css)
  for (const f of assets.fonts) files.set(`public/_site-assets/fonts/${f.name}`, f.bytes)

  const headline = await renderer.headlineFont(doc)
  const host = o.indexable ? o.host : null
  const pages: Record<string, string> = {}
  for (const page of doc.pages) {
    const html = renderer.renderStatic({ doc, pageId: page.id, canonicalHost: host, indexable: o.indexable && host !== null, images, headline })
    // The stylesheet's version tag follows its own bytes, so the output does not depend on the deploy.
    pages[page.slug] = html.replace(/\/_site-assets\/site\.css\?v=[A-Za-z0-9_-]*/g, `/_site-assets/site.css?v=${cssV}`)
  }
  const notFound = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page not found</title></head><body style="margin:0;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center"><main><h1 style="font-size:1.75rem;font-weight:600;margin:0">Page not found</h1><p><a href="/">Go to the home page</a></p></main></body></html>'

  const noindex = !(o.indexable && host !== null)
  const pkg = {
    name: `${t.slug}-site`, version: '1.0.0', private: true,
    scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
    dependencies: { next: '16.4.6', react: '19.2.4', 'react-dom': '19.2.4' },
    engines: { node: '>=20' },
  }
  const csp = "default-src 'self'; script-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'"
  const security = [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ...(noindex ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
  ]
  files.set('package.json', stable(pkg))
  files.set('next.config.mjs', [
    '// Generated by `npm run tenant:build` (apps/builder). Do not edit: change the tenant and build again.',
    `const headers = ${JSON.stringify(security, null, 2)}`,
    '',
    '/** @type {import(\'next\').NextConfig} */',
    'const config = {',
    '  poweredByHeader: false,',
    '  reactStrictMode: true,',
    "  async headers() { return [{ source: '/:path*', headers }] },",
    '}',
    'export default config',
    '',
  ].join('\n'))
  files.set('.gitignore', 'node_modules/\n.next/\n')
  files.set('app/[[...path]]/route.js', [
    "import pages from '../../site/pages.json'",
    '',
    '// Every page of the site, rendered ahead of time. Photos, fonts and the stylesheet are in public/.',
    "const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }",
    '',
    'export async function GET(_request, { params }) {',
    '  const { path = [] } = await params',
    "  const key = path.join('/')",
    '  const html = Object.prototype.hasOwnProperty.call(pages.pages, key) ? pages.pages[key] : null',
    '  if (html === null) return new Response(pages.notFound, { status: 404, headers: HEADERS })',
    '  return new Response(html, { headers: HEADERS })',
    '}',
    '',
  ].join('\n'))
  files.set('site/pages.json', JSON.stringify({ pages, notFound }))
  files.set('site/site.json', stable(doc))
  files.set('site/photos.json', stable({
    note: 'Every photo is served from public/assets/<name>. To use a real photo, overwrite the file in apps/builder/tenants/<slug>/photos/ with the same name and run `npm run tenant:build -w builder -- <slug>`.',
    photos,
  }))
  files.set('public/robots.txt', noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${host ? `Sitemap: https://${host}/sitemap.xml\n` : ''}`)
  files.set('README.txt', [
    `${doc.business.name}: website folder, generated from the ${doc.kitId} kit`,
    '',
    'Do not edit these files by hand. They are written by `npm run tenant:build -w builder -- ' + t.slug + '` (apps/builder).',
    'It is a standard Node.js app: npm install, npm run build, npm start. It needs no settings, keys or database.',
    noindex ? 'Pre-launch: every page says noindex and robots.txt disallows everything.' : `Live address: https://${host}`,
    'Forms are switched off until the contact details are real.',
    '',
  ].join('\n'))
  return { files, doc, pages: doc.pages.map((p) => p.slug), photos }
}
