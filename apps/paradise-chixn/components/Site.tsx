import Link from 'next/link'
import Image from 'next/image'
import { PRIMARY_ORDER_URL, HAS_ONLINE_ORDERING, PHONE_DISPLAY, PHONE_TEL, PUBLIC_EMAIL, INSTAGRAM_URL, FACEBOOK_URL } from '@/config/site'

/** Order link: external when a real ordering link is live, otherwise the in-site placeholder. */
export function OrderLink({ className, style, children, href = PRIMARY_ORDER_URL }: { className?: string; style?: React.CSSProperties; children: React.ReactNode; href?: string }) {
  if (/^https:\/\//i.test(href)) {
    return <a href={href} className={className} style={style} target="_blank" rel="noopener noreferrer">{children}</a>
  }
  return <Link href={href} className={className} style={style}>{children}</Link>
}

export const ORDER_LABEL = HAS_ONLINE_ORDERING ? 'Order online' : 'Online ordering soon'

export function SiteStyles() {
  return (
    <style>{`
      body { padding-bottom: 76px; }
      @media (min-width: 900px) { body { padding-bottom: 0; } }
      a { color: inherit; text-decoration: none; }
      .pc-wrap { max-width: 1120px; margin: 0 auto; padding: 0 20px; }
      .pc-eyebrow { font-family: var(--font-display); font-size: 13px; font-weight: 600; letter-spacing: .3em; text-transform: uppercase; color: var(--brand-primary); margin-bottom: 14px; }
      .pc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; padding: 0 26px; border-radius: 999px; font-weight: 700; font-size: 16px; letter-spacing: .02em; border: 2px solid transparent; transition: transform .15s, background .15s, border-color .15s; }
      .pc-btn:active { transform: scale(.97); }
      .pc-btn-gold { background: var(--brand-primary); color: #1E1E1E; }
      .pc-btn-gold:hover { background: #F0BC62; }
      .pc-btn-cream { background: var(--brand-text); color: #1E1E1E; }
      .pc-btn-ghost { border-color: rgba(250,235,216,.5); color: var(--brand-text); }
      .pc-btn-ghost:hover { border-color: var(--brand-primary); color: var(--brand-primary); }
      .pc-nav { position: sticky; top: 0; z-index: 50; background: rgba(30,30,30,.92); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border-bottom: 1px solid var(--brand-border); }
      .pc-nav-in { display: flex; align-items: center; justify-content: space-between; height: 64px; }
      .pc-nav-links { display: flex; gap: 22px; align-items: center; font-size: 14px; font-weight: 600; }
      .pc-nav-links a:hover { color: var(--brand-primary); }
      .pc-hide-sm { display: none !important; }
      @media (min-width: 900px) { .pc-hide-sm { display: inline-flex !important; } }
      .pc-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); background: rgba(30,30,30,.96); border-top: 1px solid var(--brand-border); }
      .pc-bar a { min-height: 54px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 15px; line-height: 1.1; text-align: center; }
      @media (min-width: 900px) { .pc-bar { display: none; } }
      .pc-footer { border-top: 1px solid var(--brand-border); padding: 48px 0 40px; color: var(--brand-muted); font-size: 14px; }
      .pc-footer a { color: var(--brand-text); }
      .pc-footer a:hover { color: var(--brand-primary); }
      .pc-sec { padding: 72px 0; border-top: 1px solid var(--brand-border); }
      .pc-sec h2 { font-size: clamp(32px, 7vw, 54px); letter-spacing: .01em; text-transform: uppercase; margin-bottom: 10px; }
      .pc-card { border: 1px solid var(--brand-border); border-radius: 18px; padding: 24px; background: #252321; }
      .pc-soon { display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #1E1E1E; background: var(--brand-primary); border-radius: 999px; padding: 4px 10px; }
      .pc-muted { color: var(--brand-muted); }
    `}</style>
  )
}

export function SiteNav() {
  return (
    <header className="pc-nav">
      <div className="pc-wrap pc-nav-in">
        <Link href="/" aria-label="Paradise Chixn home" style={{ display: 'flex', alignItems: 'center' }}>
          <Image src="/brand/logo-dark-bg.svg" alt="Paradise Chixn" width={88} height={51} priority />
        </Link>
        <nav className="pc-nav-links" aria-label="Main">
          <Link href="/menu">Menu</Link>
          <Link href="/find-the-truck" className="pc-hide-sm">Find the truck</Link>
          <Link href="/catering" className="pc-hide-sm">Catering</Link>
          <Link href="/about" className="pc-hide-sm">About</Link>
          <OrderLink className="pc-btn pc-btn-gold" style={{ minHeight: 40, padding: '0 18px', fontSize: 14 }}>Order</OrderLink>
        </nav>
      </div>
    </header>
  )
}

/** Thumb-reach action bar for phones. */
export function ActionBar() {
  return (
    <div className="pc-bar">
      <Link href="/menu" style={{ background: 'var(--brand-text)', color: '#1E1E1E' }}>Menu</Link>
      <OrderLink style={{ background: 'var(--brand-primary)', color: '#1E1E1E' }}>Order</OrderLink>
      <Link href="/find-the-truck" style={{ border: '2px solid rgba(250,235,216,.5)' }}>Find us</Link>
    </div>
  )
}

export function SiteFooter() {
  return (
    <footer className="pc-footer">
      <div className="pc-wrap" style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div>
          <Image src="/brand/logo-dark-bg.svg" alt="Paradise Chixn" width={138} height={80} />
          <div style={{ marginTop: 10 }}>Fire-grilled chicken bowls · Food truck</div>
        </div>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          {PHONE_DISPLAY && PHONE_TEL && <a href={PHONE_TEL}>{PHONE_DISPLAY}</a>}
          {PUBLIC_EMAIL && <a href={`mailto:${PUBLIC_EMAIL}`}>{PUBLIC_EMAIL}</a>}
          {INSTAGRAM_URL && <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>}
          {FACEBOOK_URL && <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer">Facebook</a>}
          <span>Schedule &amp; location coming soon</span>
        </div>
        <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
          <Link href="/menu">Menu</Link>
          <Link href="/order">Order</Link>
          <Link href="/find-the-truck">Find the truck</Link>
          <Link href="/catering">Catering</Link>
          <Link href="/about">About</Link>
        </div>
      </div>
      <div className="pc-wrap" style={{ marginTop: 32, fontSize: 12 }}>
        © {new Date().getFullYear()} Paradise Chixn · Site by Yakini Digital
      </div>
    </footer>
  )
}
