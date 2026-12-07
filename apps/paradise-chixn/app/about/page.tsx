import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import Image from 'next/image'
import { PageHero } from '@/components/PageHero'
import { photo } from '@/config/photos'
import { config } from '@/config/brand'

export const metadata: Metadata = {
  alternates: canonical('/about'),
  title: 'About',
  description: 'Paradise Chixn: fire-grilled chicken bowls in six styles, a yogurt drizzle, Creole Street Corn, and cup drinks.',
}

export default function AboutPage() {
  const { about } = config
  return (
    <>
      <PageHero eyebrow="About" title={about.headline} lead={about.subheadline} />
      <section className="pc-wrap" style={{ paddingTop: 36, paddingBottom: 64, display: 'grid', gap: 32, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
        <div>
          {about.story.split('\n\n').map(p => (
            <p key={p.slice(0, 24)} style={{ fontSize: 17, lineHeight: 1.7, marginBottom: 16 }}>{p}</p>
          ))}
          <p className="pc-muted" style={{ fontSize: 17, lineHeight: 1.7, borderLeft: '3px solid var(--brand-primary)', paddingLeft: 14 }}>{about.mission}</p>
          <Link href="/menu" className="pc-btn pc-btn-gold" style={{ marginTop: 24 }}>See the menu</Link>
        </div>
        <div style={{ position: 'relative', aspectRatio: '4 / 3', borderRadius: 18, overflow: 'hidden' }}>
          <Image src={photo('jerk').src} alt={photo('jerk').alt} fill sizes="(min-width: 700px) 50vw, 100vw" style={{ objectFit: 'cover' }} />
        </div>
      </section>
    </>
  )
}
