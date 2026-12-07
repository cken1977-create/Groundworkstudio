import type { Metadata, Viewport } from 'next'
import { BrandProvider } from '@yakini/ui'
import { validateBrandConfig } from '@yakini/config'
import { config } from '@/config/brand'
import { ALLOW_INDEXING } from '@/config/site'
import { SiteStyles, SiteNav, SiteFooter, ActionBar } from '@/components/Site'

// Build-time validation — fails the build if config is invalid
const validation = validateBrandConfig(config)
if (!validation.valid) {
  throw new Error(`Invalid brand config: ${validation.errors.join(', ')}`)
}

export const metadata: Metadata = {
  metadataBase: new URL(config.seo.siteUrl),
  title: {
    default: `${config.business.name} — Fire-grilled chicken bowls`,
    template: `%s · ${config.business.name}`,
  },
  description: config.business.description,
  keywords: config.seo.keywords,
  // Pre-launch: no indexing until a real domain is set (NEXT_PUBLIC_SITE_URL).
  robots: ALLOW_INDEXING ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: {
    title: `${config.business.name} — ${config.business.tagline}`,
    description: config.business.description,
    siteName: config.business.name,
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'Paradise Chixn bowls lined up on the counter' }],
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#1E1E1E',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <BrandProvider config={config}>
          <SiteStyles />
          <SiteNav />
          <main style={{ minHeight: '70vh' }}>{children}</main>
          <SiteFooter />
          <ActionBar />
        </BrandProvider>
      </body>
    </html>
  )
}
