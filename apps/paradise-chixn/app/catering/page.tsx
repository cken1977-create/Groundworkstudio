import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import { PageHero } from '@/components/PageHero'
import { photo } from '@/config/photos'

export const metadata: Metadata = {
  alternates: canonical('/catering'),
  title: 'Catering',
  description: 'Paradise Chixn catering and private events. Booking opens soon.',
}

export default function CateringPage() {
  return (
    <>
      <PageHero eyebrow="Catering" title="Bowls for the crowd" lead="Parties, work crews and events. The truck brings the full bowl menu and cooks on site." bg={photo('bbq').src} />
      <section className="pc-wrap" style={{ paddingTop: 36, paddingBottom: 64 }}>
        <div className="pc-card" style={{ maxWidth: 680 }}>
          <span className="pc-soon">Coming soon</span>
          <h2 style={{ fontSize: 28, textTransform: 'uppercase', margin: '14px 0 8px' }}>Booking opens soon</h2>
          <p className="pc-muted" style={{ lineHeight: 1.6 }}>
            Catering requests will open here shortly. All four styles, any sauce, cup drinks by the batch.
          </p>
        </div>
        <div style={{ marginTop: 32 }}>
          <Link href="/menu" className="pc-btn pc-btn-gold">See the menu</Link>
        </div>
      </section>
    </>
  )
}
