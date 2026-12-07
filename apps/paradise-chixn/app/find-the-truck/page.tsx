import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import { PageHero } from '@/components/PageHero'
import { TRUCK_SCHEDULE } from '@/config/site'

export const metadata: Metadata = {
  alternates: canonical('/find-the-truck'),
  title: 'Find the truck',
  description: 'Where to find the Paradise Chixn food truck. Schedule and locations coming soon.',
}

export default function FindTheTruckPage() {
  return (
    <>
      <PageHero eyebrow="Find the truck" title="Schedule coming soon" lead="We’re locking in our weekly spots and hours now. This page will list every stop once they’re set." />
      <section className="pc-wrap" style={{ paddingTop: 36, paddingBottom: 64 }}>
        {TRUCK_SCHEDULE.length === 0 ? (
          <div className="pc-card" style={{ maxWidth: 680 }}>
            <span className="pc-soon">Coming soon</span>
            <h2 style={{ fontSize: 28, textTransform: 'uppercase', margin: '14px 0 8px' }}>Weekly schedule</h2>
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px 18px', margin: 0 }}>
              <dt style={{ fontWeight: 700 }}>Location</dt><dd className="pc-muted" style={{ margin: 0 }}>TBD</dd>
              <dt style={{ fontWeight: 700 }}>Days</dt><dd className="pc-muted" style={{ margin: 0 }}>TBD</dd>
              <dt style={{ fontWeight: 700 }}>Hours</dt><dd className="pc-muted" style={{ margin: 0 }}>TBD</dd>
            </dl>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {TRUCK_SCHEDULE.map(s => (
              <div className="pc-card" key={`${s.day}-${s.place}`}>
                <div style={{ fontWeight: 700 }}>{s.day}</div>
                <div>{s.place}</div>
                <div className="pc-muted">{s.hours}</div>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 32 }}>
          <Link href="/menu" className="pc-btn pc-btn-gold">See the menu</Link>
        </div>
      </section>
    </>
  )
}
