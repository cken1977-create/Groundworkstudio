/**
 * "Download my site" (v1.1; built in Phase 6, docs/spec/phase-6.md). Phase 0 fixed the rules the
 * export job and the owner's Download button follow, so the tables and bucket matched them early.
 */
export const EXPORT_URL_TTL_SECONDS = 24 * 60 * 60 // signed URL life (9.3)
export const EXPORTS_PER_SITE_PER_DAY = 5           // 14.4
export const EXPORT_BUCKET = 'site-exports'

export type ExportPolicy = 'paid_or_recently_canceled' | 'any_owner'

/** Q13: site file + photos for any owner; ready-to-host pages for paying owners (or ≤ 90 days after canceling). */
export function canDownloadHtml(policy: ExportPolicy, status: string, canceledAt: Date | null, now = new Date()): boolean {
  if (policy === 'any_owner') return true
  if (status === 'active' || status === 'past_due') return true
  if (status === 'canceled' && canceledAt) return now.getTime() - canceledAt.getTime() <= 90 * 86_400_000
  return false
}

export function exportObjectPath(tenantId: string, exportId: string): string {
  return `${tenantId}/${exportId}.zip`
}

/** Only redistributable images may be zipped (image licensing tracking). */
export function exportableAssets<T extends { tenant_id: string; redistributable: boolean; deleted_at: string | null }>(assets: readonly T[], tenantId: string): T[] {
  return assets.filter((a) => a.tenant_id === tenantId && a.redistributable && !a.deleted_at)
}

// ------------------------------------------------------------------------------------------ Phase 6

/**
 * Phase 6 "Download my site" (docs/spec/phase-6.md). Two kinds of download:
 * - `content`: any owner. The site file (every word and setting), the photos the owner may take
 *   with them and their licence notes, and a README with the brand colours.
 * - `full`: paying owners (an active plan, or a plan an operator set by hand) and operators. Adds
 *   the pages as plain files that open with no internet, and a ready-to-host website folder.
 */
export type ExportTier = 'content' | 'full'
export const EXPORT_INCLUDES: Record<ExportTier, readonly ('site_file' | 'images' | 'html' | 'app')[]> = {
  content: ['site_file', 'images'],
  full: ['site_file', 'images', 'html', 'app'],
}

/** The plan gate (blocking): only a plan, or an operator, unlocks the full download. */
export function exportTier(hasPlan: boolean, role: 'owner' | 'editor' | 'operator'): ExportTier {
  return hasPlan || role === 'operator' ? 'full' : 'content'
}

/** Seconds a fresh signed link may live: never past the export's own 24-hour expiry. */
export function signedLinkSeconds(expiresAt: Date, now = new Date()): number {
  return Math.max(0, Math.min(EXPORT_URL_TTL_SECONDS, Math.floor((expiresAt.getTime() - now.getTime()) / 1000)))
}

/** Plain-English licence label for a photo in the download (never a provider, model or prompt). */
export type LicenseKind = 'owner_upload' | 'owner_site' | 'kit_licensed' | 'public_domain' | 'generated' | 'unknown'
export const LICENSE_LABELS: Record<LicenseKind, string> = {
  owner_upload: 'You uploaded this photo. It is yours to use anywhere.',
  owner_site: 'From your own website.',
  kit_licensed: 'From Yakini’s photo library. Licensed for your Yakini site only.',
  public_domain: 'Public domain. Free to use anywhere.',
  generated: 'Made for your site by Yakini. Licensed for your Yakini site only.',
  unknown: 'Not cleared for use outside your Yakini site.',
}

/** Why a photo the site uses is not in the download. */
export function skippedReason(a: { source: string; licenseKind: LicenseKind }): 'library' | 'made_for_site' | 'not_cleared' {
  if (a.licenseKind === 'kit_licensed' || a.source === 'kit-sample') return 'library'
  if (a.licenseKind === 'generated' || a.source === 'generated') return 'made_for_site'
  return 'not_cleared'
}

/** A file or folder name made from a business name: lowercase letters, digits and dashes. */
export function exportFolderName(slug: string, businessName: string): string {
  const fromSlug = slug && !slug.startsWith('draft-') ? slug : ''
  const base = (fromSlug || businessName).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `${base || 'my'}-site`
}
