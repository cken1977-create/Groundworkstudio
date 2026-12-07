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
  description: 'Paradise Chixn menu: six fire-grilled chicken bowl styles, a yogurt drizzle, Creole Street Corn, Chixn Toss, four cup drinks, and weekend notes for Southern Creole and jambalaya.',
}

export default function MenuPage() {
  return (
    <>
      <MenuStyles />
      <PageHero eyebrow="Menu" title="One bowl. Six styles." lead="Six styles, one bowl. Every bowl comes with a choice of rice and beans, toppings, a signature sauce, and a 2 oz yogurt drizzle. Default yogurt is Smoked Pecan. Southern Creole and jambalaya run as weekend specials and stay on this menu." bg={photo('lineup').src} />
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
