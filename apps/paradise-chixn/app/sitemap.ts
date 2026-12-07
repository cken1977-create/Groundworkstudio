import type { MetadataRoute } from 'next'
import { config } from '@/config/brand'

const ROUTES = ['', '/menu', '/order', '/find-the-truck', '/catering', '/about']

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map(r => ({ url: `${config.seo.siteUrl}${r}` }))
}
