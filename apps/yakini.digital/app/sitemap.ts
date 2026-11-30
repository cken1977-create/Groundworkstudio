import type { MetadataRoute } from 'next'
import { ALL } from '@/lib/watch'
import { isSpanishReadyPath, localizePath } from '@/lib/i18n/locale'

// Bump this date whenever public page content changes, so search engines re-crawl.
const LAST_MODIFIED = new Date('2026-11-29T00:00:00-06:00')

const PAGES = [
  '/',
  '/portal',
  '/contact',
  '/pricing',
  '/demo',
  '/how-it-works',
  '/custom-builds',
  '/about',
  '/apply',
  '/watch',
  '/class',
  '/privacy',
  '/holiday',
] as const

const ORIGIN = 'https://yakini.digital'

function entry(bare: string, priority: number): MetadataRoute.Sitemap[number] {
  const en = `${ORIGIN}${localizePath(bare, 'en')}`
  const ready = isSpanishReadyPath(bare, 'site')
  const es = ready ? `${ORIGIN}${localizePath(bare, 'es')}` : en
  return {
    url: en,
    lastModified: LAST_MODIFIED,
    changeFrequency: 'monthly',
    priority,
    alternates: ready ? { languages: { en, es, 'x-default': en } } : undefined,
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PAGES.map((path) => entry(path, path === '/' ? 1 : 0.7)),
    ...ALL.map((v) => entry(`/watch/${v.id}`, 0.5)),
  ]
}
