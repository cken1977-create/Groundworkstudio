import type { SiteDocInput } from '@yakini/site-schema'

/**
 * A tenant: one business whose site is generated from a Yakini kit, then served as plain files by
 * its own static host (docs/TENANTS.md). The definition is data and a pure function; nothing here
 * reads a secret or the network.
 */
export type TenantPhoto = {
  /** The photo's name: the file is photos/<id>.<ext> in the tenant folder, and the served file keeps the name. */
  id: string
  /** File name inside the tenant's photos folder, e.g. "mojo.webp". Overwrite it to swap the photo. */
  file: string
  alt: string
  /** Placeholder photos are made by Yakini until the owner supplies real ones. Listed in the build report. */
  placeholder: boolean
}

export type TenantDefinition = {
  slug: string
  /** Folder holding the photos (absolute path). */
  photosDir: string
  photos: readonly TenantPhoto[]
  /** The site file. `assetIdFor` gives the stable asset id of a photo (see tenantAssetId). */
  doc: (assetIdFor: (photoId: string) => string) => SiteDocInput
}

export type TenantBuildOptions = {
  /**
   * The address the site is served from, once it has one (a domain the owner approved). Null before
   * launch: every page then says noindex, carries no canonical or og:url tag, and robots.txt
   * disallows everything.
   */
  host: string | null
  /** Search engines may index only when this is true AND a host is set. */
  indexable: boolean
}
