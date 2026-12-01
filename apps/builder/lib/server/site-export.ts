import 'server-only'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as Sentry from '@sentry/nextjs'
import { sampleImageById } from '@yakini/kits'
import { loadSiteDoc, type SiteDoc } from '@yakini/site-schema'
import { assetIdsIn } from '@/lib/draft/preview'
import { buildSiteExport, type ExportPhoto, type SiteAssetFiles } from '@/lib/export/bundle'
import { exportFolderName, exportObjectPath, exportTier, signedLinkSeconds, type ExportTier } from '@/lib/exports'
import { headlineFor } from '@/lib/site/headline-cache'
import FONT_FILES from '@/lib/site/font-files.json'
import { siteRenderer } from '@/lib/site/renderer'
import { ExportError, type ExportRow } from './export-store'
import { canPublish, type Manager } from './publish'
import type { Runtime } from './runtime'

/**
 * Phase 6 "Download my site" (docs/spec/phase-6.md, R3): the owner makes a zip of their site and
 * downloads it with a link that works for 24 hours. Owners and operators only; editors can't.
 * The plan gate blocks: without a plan the download is the site file and the owner's own photos;
 * a plan adds the ready-to-open pages and the ready-to-host website folder. Every download made
 * and every download click is in the audit log. Nothing here reads or writes a secret (R11).
 */
export type ExportResultCode = 'owner_only' | 'taken_down' | 'too_many' | 'needs_plan' | 'failed' | 'ready' | 'expired' | 'not_ready' | 'bad_input'

export const EXPORT_RESULTS: Record<ExportResultCode, string> = {
  owner_only: 'Only the owner can download the site.',
  taken_down: 'Your site is paused. Please contact Yakini.',
  too_many: 'You made 5 downloads today. Please try again tomorrow, or use one of the links below.',
  needs_plan: 'Ready-to-open pages and the website folder come with every plan.',
  failed: 'We couldn’t make your download just now. Nothing changed on your site. Please try again.',
  ready: 'Your download is ready. The link works for 24 hours.',
  expired: 'That link is more than 24 hours old. Make a new download below.',
  not_ready: 'That download isn’t ready. Please make a new one.',
  bad_input: 'Please try that again.',
}

export type ExportView = { manage: boolean; tier: ExportTier; hasPlan: boolean; operator: boolean; rows: (ExportRow & { linkLive: boolean })[]; published: boolean }

export async function exportView(rt: Runtime, m: Manager, now = new Date()): Promise<ExportView> {
  const manage = canPublish(m.role)
  const rows = manage ? await rt.store.siteExports(m.site.siteId, 10) : []
  return {
    manage, tier: exportTier(m.info.hasPlan, m.role), hasPlan: m.info.hasPlan, operator: m.role === 'operator',
    rows: rows.map((r) => ({ ...r, linkLive: r.status === 'ready' && r.expiresAt !== null && r.expiresAt.getTime() > now.getTime() })),
    published: Boolean(m.info.publishedVersionId),
  }
}

const actor = (m: Manager): 'owner' | 'operator' => (m.role === 'operator' ? 'operator' : 'owner')

/** The site stylesheet and the font files of this site's font pair (all of their scripts). */
const SUBSETS = '(latin|latin-ext|cyrillic|cyrillic-ext|greek|greek-ext|vietnamese|math|symbols)'
export function siteAssetFiles(fontPair: string, dir = process.env.SITE_ASSETS_DIR ?? join(process.cwd(), 'public', '_site-assets')): SiteAssetFiles {
  const css = readFileSync(join(dir, 'site.css'), 'utf8')
  const keys = (FONT_FILES as Record<string, string[]>)[fontPair] ?? []
  const pats = keys.map((k) => { const [, family, style] = k.match(/^(.+)-(normal|italic)$/)!; return new RegExp(`^${family}-${SUBSETS}-(wght|\\d{3})-${style}\\.woff2$`) })
  const names = readdirSync(join(dir, 'fonts')).filter((n) => pats.some((p) => p.test(n))).sort()
  return { css, fonts: names.map((name) => ({ name, bytes: readFileSync(join(dir, 'fonts', name)) })) }
}

async function exportDoc(rt: Runtime, m: Manager): Promise<{ doc: SiteDoc; versionId: string | null; version: { kind: 'published'; number: number } | { kind: 'draft' } }> {
  if (m.info.publishedVersionId) {
    const v = await rt.store.getVersion(m.site.siteId, m.info.publishedVersionId)
    if (v) return { doc: loadSiteDoc(v.doc).doc, versionId: m.info.publishedVersionId, version: { kind: 'published', number: v.number } }
  }
  return { doc: loadSiteDoc(m.site.doc).doc, versionId: null, version: { kind: 'draft' } }
}

/** Make a download now (a site is small: a few pages and photos), store it, and mark it ready. */
export async function makeSiteExport(rt: Runtime, m: Manager): Promise<ExportResultCode> {
  if (!canPublish(m.role)) return 'owner_only'
  if (m.info.takedown) return 'taken_down'
  const tier = exportTier(m.info.hasPlan, m.role)
  let id: string
  try { id = await rt.store.startSiteExport(m.site.siteId, m.user.id, actor(m), tier === 'full') } catch (e) {
    if (e instanceof ExportError && (e.code === 'too_many' || e.code === 'taken_down' || e.code === 'needs_plan')) return e.code
    throw e
  }
  try {
    const { doc, versionId, version } = await exportDoc(rt, m)
    const used = assetIdsIn(doc)
    const assets = await rt.store.exportAssets(m.site.tenantId)
    const photos: ExportPhoto[] = []
    for (const a of assets) {
      if (!a.redistributable) continue
      const file = await rt.store.getAsset(m.site.tenantId, a.id)
      if (file) photos.push({ meta: { ...a, mime: file.mime }, bytes: file.bytes })
    }
    const full = tier === 'full'
    let headline = null
    if (full) {
      try { headline = (await headlineFor(rt, { siteId: m.site.siteId, versionId, doc })).font } catch (e) { Sentry.captureException(e, { tags: { area: 'site-export-font' } }) }
    }
    const bundle = buildSiteExport({
      doc, siteId: m.site.siteId, slug: m.info.slug, folder: exportFolderName(m.info.slug, m.info.tenantName), tier, version,
      liveHost: m.info.publishedVersionId && m.info.primaryHost ? m.info.primaryHost : null,
      photos, leftOut: assets.filter((a) => !a.redistributable && used.has(a.id)),
      librarySamples: [...used].filter((x) => sampleImageById(x)),
      siteAssets: full ? siteAssetFiles(doc.style.fontPair) : null,
      renderer: full ? siteRenderer() : null, headline, generatedAt: new Date(),
    })
    const path = exportObjectPath(m.site.tenantId, id)
    await rt.store.putExportFile(path, bundle.zip)
    await rt.store.finishSiteExport(id, {
      path, bytes: bundle.zip.length, sha256: createHash('sha256').update(bundle.zip).digest('hex'),
      files: bundle.files, photos: bundle.photos, leftOut: bundle.leftOut,
    })
    return 'ready'
  } catch (e) {
    Sentry.captureException(e, { tags: { area: 'site-export' } }) // never the doc or file contents
    await rt.store.failSiteExport(id, 'build').catch(() => {})
    return 'failed'
  }
}

export type DownloadResult = { url: string } | { file: Buffer; filename: string } | ExportResultCode

/** A download click: audited and counted; a signed link that ends no later than the 24 hours. */
export async function exportDownload(rt: Runtime, m: Manager, exportId: string): Promise<DownloadResult> {
  if (!canPublish(m.role)) return 'owner_only'
  let r
  try { r = await rt.store.recordExportDownload(exportId, m.site.siteId, m.user.id, actor(m)) } catch (e) {
    if (e instanceof ExportError) return e.code === 'expired' ? 'expired' : 'not_ready'
    throw e
  }
  const filename = `${exportFolderName(m.info.slug, m.info.tenantName)}.zip`
  if (rt.testMode && rt.store.exportFile) {
    const file = await rt.store.exportFile(r.path)
    return file ? { file, filename } : 'not_ready'
  }
  const seconds = signedLinkSeconds(r.expiresAt)
  if (seconds < 1) return 'expired'
  return { url: await rt.store.exportDownloadUrl(r.path, seconds, filename) }
}
