import type { Metadata } from 'next'
import { canonical } from '@/config/site'
import Link from 'next/link'
import Image from 'next/image'
import { MenuStyles, StyleCards, SizePicker, MenuImage } from '@/components/Menu'
import { OrderLink, ORDER_LABEL } from '@/components/Site'
import { Reveal, RevealStyles } from '@/components/Reveal'
import { BOWL_BASE, SAUCE_SWAP_NOTE, DRINKS, COMBOS, SIZES, SIGNATURE_SAUCES, SIDES, TOSS, YOGURT_SAUCES, WEEKEND_PRICES, SECTION_PHOTOS, usd } from '@/config/menu'
import { photo } from '@/config/photos'
import { TRUCK_SCHEDULE } from '@/config/site'

export const metadata: Metadata = {
  alternates: canonical('/'),
}

export default function HomePage() {
  return (
    <>
      <style>{`
        .h-hero { position: relative; min-height: calc(100svh - 64px); display: flex; align-items: flex-end; padding: 96px 0 56px; overflow: hidden; background: #1E1E1E; }
        .h-hero-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(30,30,30,.35) 0%, rgba(30,30,30,.7) 50%, rgba(30,30,30,.98) 100%); }
        .h-hero h1 { font-size: clamp(44px, 11vw, 96px); text-transform: uppercase; letter-spacing: .01em; line-height: 1; margin: 18px 0; max-width: 12ch; }
        .h-hero h1 em { color: var(--brand-primary); font-style: normal; }
        .h-ctas { display: grid; gap: 12px; margin-top: 28px; }
        @media (min-width: 640px) { .h-ctas { display: flex; flex-wrap: wrap; } }
        .h-two { display: grid; gap: 20px; margin-top: 28px; }
        @media (min-width: 900px) { .h-two { grid-template-columns: 1fr 1fr; } }
      `}</style>
      <RevealStyles />
      <MenuStyles />

      <section className="h-hero">
        <Image src={SECTION_PHOTOS.lineup.src} alt={SECTION_PHOTOS.lineup.alt} fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="h-hero-shade" />
        <div className="pc-wrap" style={{ width: '100%', position: 'relative' }}>
          <Reveal>
            <Image src="/brand/logo-dark-bg.svg" alt="Paradise Chixn" width={190} height={110} priority />
            <h1>Chixn is <em>what we do.</em></h1>
          </Reveal>
          <Reveal delay={140}>
            <p style={{ fontSize: 18, maxWidth: 560, lineHeight: 1.6 }}>
              Fire-grilled chicken bowls in six styles. Mojo-marinated thigh over rice and beans, with a signature sauce and a yogurt drizzle. Regular {usd(SIZES[0].price)} · Big {usd(SIZES[1].price)}.
            </p>
          </Reveal>
          <Reveal delay={260}>
            <div className="h-ctas">
              <Link href="/menu" className="pc-btn pc-btn-gold">See the menu</Link>
              <OrderLink className="pc-btn pc-btn-ghost">{ORDER_LABEL}</OrderLink>
              <Link href="/find-the-truck" className="pc-btn pc-btn-ghost">Find the truck</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="styles-h">
        <div className="pc-wrap">
          <div className="pc-eyebrow">One bowl · Six styles</div>
          <h2 id="styles-h">Pick your style</h2>
          <p className="pc-muted" style={{ maxWidth: 680, lineHeight: 1.6 }}>{BOWL_BASE} {SAUCE_SWAP_NOTE}</p>
          <StyleCards />
          <SizePicker />
          <div style={{ marginTop: 28 }}>
            <Link href="/menu" className="pc-btn pc-btn-cream">Full menu &amp; prices</Link>
          </div>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="sauce-h">
        <div className="pc-wrap h-two" style={{ alignItems: 'center', marginTop: 0 }}>
          <div>
            <div className="pc-eyebrow">Signature sauces + yogurt</div>
            <h2 id="sauce-h">Sauce is the move</h2>
            <p className="pc-muted" style={{ lineHeight: 1.6 }}>Signature: {SIGNATURE_SAUCES.join(' · ')}. Every bowl also gets a 2 oz yogurt drizzle. Default is Smoked Pecan; pepita or benne swap at no charge. Extra signature sauce {usd(1)}; extra yogurt {usd(2)}.</p>
          </div>
          <MenuImage photo={SECTION_PHOTOS.sauces} sizes="(min-width: 900px) 540px, 100vw" />
        </div>
        <div className="pc-wrap" style={{ marginTop: 28 }}>
          <div className="mn-styles">
            {YOGURT_SAUCES.map(y => (
              <article className="mn-style" key={y.id}>
                <div className="mn-style-img">
                  <Image src={photo(y.id).src} alt={photo(y.id).alt} fill sizes="(min-width: 1100px) 270px, (min-width: 560px) 50vw, 100vw" style={{ objectFit: 'cover' }} />
                </div>
                <div className="mn-style-body">
                  <h3>{y.name}</h3>
                  <p className="pc-muted" style={{ lineHeight: 1.5 }}>{y.blurb}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="sides-h">
        <div className="pc-wrap">
          <div className="pc-eyebrow">On the side</div>
          <h2 id="sides-h">Creole street corn</h2>
          <p className="pc-muted" style={{ maxWidth: 680, lineHeight: 1.6 }}>Corn lives here, not in the bowl. {SIDES.map(s => `${s.name} ${usd(s.price)}`).join(' · ')}.</p>
          <div className="h-two">
            {SIDES.map(s => (
              <div key={s.id}>
                <MenuImage photo={photo(s.id)} sizes="(min-width: 900px) 540px, 100vw" />
                <h3 style={{ fontSize: 24, textTransform: 'uppercase', marginTop: 14 }}>{s.name} · {usd(s.price)}</h3>
                <p className="pc-muted">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="weekends-h">
        <div className="pc-wrap">
          <div className="pc-eyebrow">Weekends</div>
          <h2 id="weekends-h">Still on the menu</h2>
          <p className="pc-muted" style={{ maxWidth: 720, lineHeight: 1.6 }}>Southern Creole and Chicken &amp; Andouille Jambalaya stay on the board with the other four styles. They run as weekend specials so the weekday line stays fast. Southern Creole {usd(WEEKEND_PRICES['southern-creole'].regular)} / {usd(WEEKEND_PRICES['southern-creole'].big)}. Jambalaya {usd(WEEKEND_PRICES.jambalaya.regular)} / {usd(WEEKEND_PRICES.jambalaya.big)}.</p>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="toss-h">
        <div className="pc-wrap h-two" style={{ alignItems: 'center', marginTop: 0 }}>
          <MenuImage photo={photo('chixn-toss')} sizes="(min-width: 900px) 540px, 100vw" />
          <div>
            <div className="pc-eyebrow">No sides, all chixn</div>
            <h2 id="toss-h">{TOSS.name} · {usd(TOSS.price)}</h2>
            <p className="pc-muted" style={{ lineHeight: 1.6 }}>{TOSS.detail}</p>
          </div>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="drinks-h">
        <div className="pc-wrap">
          <div className="pc-eyebrow">Make it a combo</div>
          <h2 id="drinks-h">Cold cups</h2>
          <p className="pc-muted">{DRINKS.map(d => d.name).join(' · ')}: {usd(DRINKS[0].price)} each, 16 oz cups. Canned and jarred house drinks are coming soon — they need a separate permit.</p>
          <p className="pc-muted" style={{ marginTop: 6 }}>{COMBOS.map(c => `${c.name} ${usd(c.price)}`).join(' · ')}</p>
          <div className="h-two">
            <MenuImage photo={SECTION_PHOTOS.drinks} sizes="(min-width: 900px) 540px, 100vw" />
            <MenuImage photo={photo('regular-combo')} sizes="(min-width: 900px) 540px, 100vw" />
          </div>
        </div>
      </section>

      <section className="pc-sec" id="find-us" aria-labelledby="find-h">
        <div className="pc-wrap h-two">
          <div className="pc-card">
            <span className="pc-soon">Coming soon</span>
            <h2 id="find-h" style={{ fontSize: 'clamp(28px, 6vw, 40px)', marginTop: 14 }}>Find the truck</h2>
            <p className="pc-muted" style={{ lineHeight: 1.6 }}>
              {TRUCK_SCHEDULE.length === 0
                ? 'Our weekly schedule and spots are being set now. Check back here for where we’ll be parked.'
                : 'See this week’s stops.'}
            </p>
            <Link href="/find-the-truck" className="pc-btn pc-btn-ghost" style={{ marginTop: 18 }}>Schedule</Link>
          </div>
          <div className="pc-card">
            <span className="pc-soon">Coming soon</span>
            <h2 style={{ fontSize: 'clamp(28px, 6vw, 40px)', marginTop: 14 }}>Order ahead</h2>
            <p className="pc-muted" style={{ lineHeight: 1.6 }}>Online ordering for pickup and delivery is on the way. For now, order at the window.</p>
            <OrderLink className="pc-btn pc-btn-gold" style={{ marginTop: 18 }}>{ORDER_LABEL}</OrderLink>
          </div>
        </div>
      </section>

      <section className="pc-sec" aria-labelledby="story-h">
        <div className="pc-wrap" style={{ maxWidth: 760 }}>
          <div className="pc-eyebrow">Our story</div>
          <h2 id="story-h">One truck. One bird. Done right.</h2>
          <p className="pc-muted" style={{ lineHeight: 1.7, fontSize: 17 }}>
            Paradise Chixn keeps it simple on purpose: boneless thigh, fire-grilled to order, a signature sauce, a yogurt drizzle, and fresh cold cups. Big flavor, fair prices and a bowl worth finding the truck for.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 22 }}>
            <Link href="/about" className="pc-btn pc-btn-ghost">About us</Link>
            <Link href="/catering" className="pc-btn pc-btn-ghost">Catering</Link>
          </div>
        </div>
      </section>
    </>
  )
}
