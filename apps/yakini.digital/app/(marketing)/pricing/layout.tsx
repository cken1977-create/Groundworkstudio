import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/i18n/meta'
import { pricingPageCopy } from '@/lib/i18n/pricing-copy'

const copy = pricingPageCopy('en')

export const metadata: Metadata = pageMetadata('en', '/pricing', {
  title: copy.metaTitle,
  description: copy.metaDescription,
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
