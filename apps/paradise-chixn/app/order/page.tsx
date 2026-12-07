import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import { PageHero } from '@/components/PageHero'
import { ORDER_CHANNELS, HAS_ONLINE_ORDERING } from '@/config/site'

export const metadata: Metadata = {
  alternates: canonical('/order'),
  title: 'Order',
  description: 'Order Paradise Chixn. Online ordering for pickup and delivery is coming soon.',
}

export default function OrderPage() {
  return (
    <>
      <PageHero
        eyebrow="Order"
        title={HAS_ONLINE_ORDERING ? 'Order online' : 'Online ordering soon'}
        lead={HAS_ONLINE_ORDERING ? 'Pick how you want it.' : 'Pickup and delivery ordering is on the way. Until then, order at the truck window.'}
      />
      <section id="coming-soon" className="pc-wrap" style={{ paddingTop: 36, paddingBottom: 64, scrollMarginTop: 80 }}>
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {ORDER_CHANNELS.map(c => (
            <div className="pc-card" key={c.id}>
              {!c.live && <span className="pc-soon">Coming soon</span>}
              <h2 style={{ fontSize: 26, textTransform: 'uppercase', margin: '14px 0 6px' }}>{c.label}</h2>
              <p className="pc-muted" style={{ lineHeight: 1.6 }}>{c.detail}</p>
              {c.live ? (
                <a href={c.url} className="pc-btn pc-btn-gold" style={{ marginTop: 18 }} target="_blank" rel="noopener noreferrer">Start order</a>
              ) : (
                <span className="pc-btn pc-btn-ghost" aria-disabled="true" style={{ marginTop: 18, opacity: 0.6, cursor: 'default' }}>Not open yet</span>
              )}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 36, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link href="/menu" className="pc-btn pc-btn-cream">See the menu</Link>
          <Link href="/find-the-truck" className="pc-btn pc-btn-ghost">Find the truck</Link>
        </div>
      </section>
    </>
  )
}
