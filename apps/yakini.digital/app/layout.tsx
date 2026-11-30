import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { LOCALE_HEADER, type Locale } from '@/lib/i18n/locale'
import { rootMetadata } from '@/lib/i18n/meta'
import { shellCopy } from '@/lib/i18n/shell'

export async function generateMetadata(): Promise<Metadata> {
  const locale: Locale = (await headers()).get(LOCALE_HEADER) === 'es' ? 'es' : 'en'
  const meta = rootMetadata(locale)
  return { ...meta, keywords: shellCopy(locale).meta.keywords, metadataBase: new URL('https://yakini.digital'), robots: { index: true, follow: true } }
}

export const viewport: Viewport = {
  themeColor: '#0A0908',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale: Locale = (await headers()).get(LOCALE_HEADER) === 'es' ? 'es' : 'en'
  return (
    <html lang={locale}>
      <body style={{ margin: 0, padding: 0, background: '#0A0908' }}>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
