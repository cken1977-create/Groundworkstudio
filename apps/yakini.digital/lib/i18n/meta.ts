import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { SHARE_IMAGE } from '@/lib/share'
import { alternatesFor, LOCALE_HEADER, type Locale } from './locale'
import { shellCopy } from './shell'

export async function requestLocale(): Promise<Locale> {
  const header = (await headers()).get(LOCALE_HEADER)
  return header === 'es' ? 'es' : 'en'
}

export function pageMetadata(
  locale: Locale,
  barePath: string,
  parts: { title: string; description: string; ogTitle?: string },
): Metadata {
  const a = alternatesFor(barePath)
  return {
    title: parts.title,
    description: parts.description,
    alternates: { canonical: a.canonical, languages: a.languages },
    openGraph: {
      title: parts.ogTitle ?? parts.title,
      description: parts.description,
      locale: locale === 'es' ? 'es_MX' : 'en_US',
      alternateLocale: locale === 'es' ? ['en_US'] : ['es_MX'],
      url: a.canonical,
      images: [SHARE_IMAGE],
      siteName: 'Yakini',
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: parts.ogTitle ?? parts.title, description: parts.description, images: [SHARE_IMAGE.url] },
  }
}

export function rootMetadata(locale: Locale): Metadata {
  const t = shellCopy(locale).meta
  return pageMetadata(locale, '/', { title: t.siteTitle, description: t.siteDescription, ogTitle: t.ogTitle })
}
