import type { MetadataRoute } from 'next'
import { ALLOW_INDEXING, SITE_URL } from '@/config/site'

export default function robots(): MetadataRoute.Robots {
  if (!ALLOW_INDEXING) {
    // Pre-launch / preview: keep the site out of search until the domain is live.
    return { rules: { userAgent: '*', disallow: '/' } }
  }
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE_URL}/sitemap.xml` }
}
