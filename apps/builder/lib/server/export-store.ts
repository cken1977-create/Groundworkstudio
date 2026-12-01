import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EXPORT_BUCKET, type ExportTier, type LicenseKind } from '@/lib/exports'
import type { ExportAssetMeta } from '@/lib/export/bundle'
import type { MemBase, MemPublishState } from './publish-store'

/**
 * Phase 6 storage: the owner's "Download my site" files (docs/spec/phase-6.md). Rows go through
 * the server-only functions of migration 20261203000100 (plan gate, daily limit, audit log, 24-hour
 * expiry); the zip lives in the private `site-exports` bucket at <tenant>/<export>.zip and is only
 * ever handed out as a freshly signed link that ends no later than the row's expiry. The memory
 * version mirrors the functions for tests and the local browser-test server.
 */
export type ExportStatus = 'queued' | 'building' | 'ready' | 'failed' | 'expired'
export type ExportRow = {
  id: string
  tier: ExportTier
  status: ExportStatus
  bytes: number | null
  photoCount: number | null
  leftOutCount: number | null
  downloadCount: number
  createdAt: Date
  expiresAt: Date | null
}

export type ExportErrorCode = 'not_found' | 'taken_down' | 'needs_plan' | 'too_many' | 'expired' | 'not_ready'
export class ExportError extends Error {
  constructor(public readonly code: ExportErrorCode) { super(code); this.name = 'ExportError' }
}
const CODES: ExportErrorCode[] = ['taken_down', 'needs_plan', 'too_many', 'expired', 'not_ready']

export interface ExportStore {
  /** The tenant's photos and logo (not deleted), with licence details. Never the licence prompt. */
  exportAssets(tenantId: string): Promise<ExportAssetMeta[]>
  startSiteExport(siteId: string, userId: string, actorKind: 'owner' | 'operator', full: boolean): Promise<string>
  putExportFile(path: string, zip: Buffer): Promise<void>
  finishSiteExport(exportId: string, r: { path: string; bytes: number; sha256: string; files: number; photos: number; leftOut: number }): Promise<Date>
  failSiteExport(exportId: string, code: string): Promise<void>
  siteExports(siteId: string, limit: number): Promise<ExportRow[]>
  /** Audits and counts a click; returns where the file is and when its link must end. */
  recordExportDownload(exportId: string, siteId: string, userId: string, actorKind: 'owner' | 'operator'): Promise<{ path: string; expiresAt: Date; tier: ExportTier }>
  /** A signed link to the zip, valid for `seconds` (never more than the export's remaining life). */
  exportDownloadUrl(path: string, seconds: number, filename: string): Promise<string>
  /** Test mode only: the stored zip (the memory store has no signed links). */
  exportFile?(path: string): Promise<Buffer | null>
}

const row = (r: Record<string, unknown>): ExportRow => ({
  id: r.id as string, tier: r.tier as ExportTier, status: r.status as ExportStatus,
  bytes: (r.bytes as number | null) ?? null, photoCount: (r.photo_count as number | null) ?? null, leftOutCount: (r.left_out_count as number | null) ?? null,
  downloadCount: Number(r.download_count ?? 0), createdAt: new Date(r.created_at as string), expiresAt: r.expires_at ? new Date(r.expires_at as string) : null,
})

export function createSupabaseExportStore(db: SupabaseClient<any, any, any>): ExportStore { // eslint-disable-line @typescript-eslint/no-explicit-any
  const fail = (what: string, error: { message?: string } | null): never => {
    for (const code of CODES) if (error?.message?.includes(code)) throw new ExportError(code)
    if (error?.message?.includes('not_found')) throw new ExportError('not_found')
    throw new Error(`export ${what} failed`) // never row contents or the storage message (14.2)
  }
  return {
    async exportAssets(tenantId) {
      const { data, error } = await db.from('assets')
        .select('id, kind, mime, width, height, alt, source, license_kind, license_note, redistributable')
        .eq('tenant_id', tenantId).is('deleted_at', null).order('created_at', { ascending: true }).limit(500)
      if (error) fail('assets', error)
      return (data ?? []).map((a) => ({
        id: a.id as string, kind: a.kind as ExportAssetMeta['kind'], mime: a.mime as string, width: (a.width as number) ?? null, height: (a.height as number) ?? null,
        alt: (a.alt as string) ?? null, source: a.source as string, licenseKind: a.license_kind as LicenseKind, licenseNote: (a.license_note as string) ?? null,
        redistributable: Boolean(a.redistributable),
      }))
    },
    async startSiteExport(siteId, userId, actorKind, full) {
      const { data, error } = await db.rpc('start_site_export', { p_site: siteId, p_user: userId, p_actor_kind: actorKind, p_full: full })
      if (error) fail('start', error)
      return data as string
    },
    async putExportFile(path, zip) {
      const { error } = await db.storage.from(EXPORT_BUCKET).upload(path, zip, { contentType: 'application/zip', upsert: false, cacheControl: 'no-store' })
      if (error) throw new Error('export upload failed')
    },
    async finishSiteExport(exportId, r) {
      const { data, error } = await db.rpc('finish_site_export', { p_export: exportId, p_path: r.path, p_bytes: r.bytes, p_sha256: r.sha256, p_files: r.files, p_photos: r.photos, p_left_out: r.leftOut })
      if (error) fail('finish', error)
      return new Date(data as string)
    },
    async failSiteExport(exportId, code) {
      const { error } = await db.rpc('fail_site_export', { p_export: exportId, p_code: code })
      if (error) fail('fail', error)
    },
    async siteExports(siteId, limit) {
      const { data, error } = await db.from('exports')
        .select('id, tier, status, bytes, photo_count, left_out_count, download_count, created_at, expires_at')
        .eq('site_id', siteId).order('created_at', { ascending: false }).limit(limit)
      if (error) fail('list', error)
      return (data ?? []).map((r) => row(r as Record<string, unknown>))
    },
    async recordExportDownload(exportId, siteId, userId, actorKind) {
      const { data, error } = await db.rpc('record_export_download', { p_export: exportId, p_site: siteId, p_user: userId, p_actor_kind: actorKind })
      if (error) fail('download', error)
      const r = (Array.isArray(data) ? data[0] : data) as { storage_path: string; expires_at: string; tier: ExportTier } | undefined
      if (!r) throw new ExportError('not_found')
      return { path: r.storage_path, expiresAt: new Date(r.expires_at), tier: r.tier }
    },
    async exportDownloadUrl(path, seconds, filename) {
      const { data, error } = await db.storage.from(EXPORT_BUCKET).createSignedUrl(path, seconds, { download: filename })
      if (error || !data?.signedUrl) throw new Error('export link failed')
      return data.signedUrl
    },
  }
}

/** What the memory export store keeps (tests and the local e2e server). */
type MemExport = ExportRow & { tenantId: string; siteId: string; path: string | null }
export type MemExportState = { exports: MemExport[]; files: Map<string, Buffer> }
type MemAsset = { id: string; tenantId: string; kind: 'logo' | 'image'; mime: string; width: number; height: number; alt: string; source: string; licenseKind: string; licenseNote: string; redistributable: boolean }

export function createMemoryExportStore(base: MemBase, p3: MemPublishState, assets: Map<string, MemAsset>): ExportStore & { _p6: MemExportState } {
  const st: MemExportState = { exports: [], files: new Map() }
  const audit = (tenantId: string, action: string, siteId: string, details: Record<string, unknown>) => p3.audit.push({ tenantId, action, targetId: siteId, details })
  const hasPlan = (tenantId: string) => p3.tenantPlan.get(tenantId) ?? ['active', 'past_due'].includes(base.tenants.get(tenantId)?.status ?? '')
  const find = (id: string) => st.exports.find((e) => e.id === id)
  const strip = ({ tenantId: _t, siteId: _s, path: _p, ...r }: MemExport): ExportRow => structuredClone(r) // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    _p6: st,
    async exportAssets(tenantId) {
      return [...assets.values()].filter((a) => a.tenantId === tenantId).map((a) => ({
        id: a.id, kind: a.kind, mime: a.mime, width: a.width, height: a.height, alt: a.alt, source: a.source,
        licenseKind: a.licenseKind as LicenseKind, licenseNote: a.licenseNote, redistributable: a.redistributable,
      }))
    },
    async startSiteExport(siteId, userId, actorKind, full) {
      const s = base.sites.get(siteId)
      if (!s || s.deleted) throw new ExportError('not_found')
      if (s.takenDown || p3.site.get(siteId)?.takedown) throw new ExportError('taken_down')
      if (full && actorKind !== 'operator' && !hasPlan(s.tenantId)) throw new ExportError('needs_plan')
      const dayAgo = Date.now() - 86_400_000
      if (st.exports.filter((e) => e.siteId === siteId && e.createdAt.getTime() > dayAgo).length >= 5) throw new ExportError('too_many')
      const id = crypto.randomUUID()
      const tier: ExportTier = full ? 'full' : 'content'
      st.exports.push({ id, tenantId: s.tenantId, siteId, path: null, tier, status: 'building', bytes: null, photoCount: null, leftOutCount: null, downloadCount: 0, createdAt: new Date(), expiresAt: null })
      audit(s.tenantId, 'export.create', siteId, { kind: 'site', export_id: id, tier, by: userId, actorKind })
      return id
    },
    async putExportFile(path, zip) { st.files.set(path, Buffer.from(zip)) },
    async finishSiteExport(exportId, r) {
      const e = find(exportId)
      if (!e) throw new ExportError('not_found')
      if (e.status !== 'building' || r.path !== `${e.tenantId}/${e.id}.zip`) throw new Error('export finish failed')
      Object.assign(e, { status: 'ready', path: r.path, bytes: r.bytes, photoCount: r.photos, leftOutCount: r.leftOut, expiresAt: new Date(Date.now() + 86_400_000) })
      return e.expiresAt!
    },
    async failSiteExport(exportId) {
      const e = find(exportId)
      if (e && (e.status === 'building' || e.status === 'queued')) e.status = 'failed'
    },
    async siteExports(siteId, limit) {
      return st.exports.filter((e) => e.siteId === siteId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit).map(strip)
    },
    async recordExportDownload(exportId, siteId, userId, actorKind) {
      const e = find(exportId)
      if (!e || e.siteId !== siteId) throw new ExportError('not_found')
      if (e.status === 'expired' || (e.status === 'ready' && e.expiresAt!.getTime() <= Date.now())) throw new ExportError('expired')
      if (e.status !== 'ready' || !e.path) throw new ExportError('not_ready')
      e.downloadCount++
      audit(e.tenantId, 'export.download', siteId, { export_id: e.id, tier: e.tier, by: userId, actorKind })
      return { path: e.path, expiresAt: e.expiresAt!, tier: e.tier }
    },
    async exportDownloadUrl() { throw new Error('test mode has no signed links') },
    async exportFile(path) { return st.files.get(path) ?? null },
  }
}
