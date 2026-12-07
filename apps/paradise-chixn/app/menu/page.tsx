import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import { MenuStyles, FullMenu } from '@/components/Menu'
import { OrderLink, ORDER_LABEL } from '@/components/Site'
import { PageHero } from '@/components/PageHero'
import { photo } from '@/config/photos'

export const metadata: Metadata = {
  alternates: canonical('/menu'),
  title: 'Menu',
  description: 'Paradise Chixn menu: fire-grilled chicken bowls in Green Chile Lemon Pepper, Jerk, BBQ and Southern Creole. Regular $10, Big $13. Chixn Toss, cup drinks and combos.',
}

export default function MenuPage() {
  return (
    <>
      <MenuStyles />
      <PageHero eyebrow="Menu" title="One bowl. Four styles." lead="Pick a style, pick a size. Every bowl comes with its house sauce, and any sauce swaps onto any style." bg={photo('lineup').src} />
      <div className="pc-wrap" style={{ paddingTop: 36, paddingBottom: 64 }}>
        <FullMenu />
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 36 }}>
          <OrderLink className="pc-btn pc-btn-gold">{ORDER_LABEL}</OrderLink>
          <Link href="/find-the-truck" className="pc-btn pc-btn-ghost">Find the truck</Link>
        </div>
      </div>
    </>
  )
}
