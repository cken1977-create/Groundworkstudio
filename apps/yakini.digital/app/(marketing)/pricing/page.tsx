
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SiteShell } from '@/components/SiteShell'
import { BuildPicker } from '@/components/pricing/BuildPicker'
import {
  DEMO_URL,
  HOURLY_RATE,
  KITS,
  SETUPS,
  SIZES,
  formatUsd,
  moneyLabel,
} from '@/lib/pricing'
import { localeFromPath, localizePath } from '@/lib/i18n/locale'
import {
  kitDisplayName,
  moneyLabelEs,
  pickerCopy,
  pricingNotes,
  pricingPageCopy,
  setupDisplay,
  sizeCapacity,
  sizeDisplayName,
  sizeSupport,
} from '@/lib/i18n/pricing-copy'

export default function PricingPage() {
  const locale = localeFromPath(usePathname() || '/')
  const t = pricingPageCopy(locale)
  const notes = pricingNotes(locale)
  const [first, ...rest] = notes.headline.split('. ')
  const headlineRest = rest.join('. ')
  const demo = localizePath(DEMO_URL, locale)
  return (
    <SiteShell>
      <style>{PAGE_CSS}</style>

      <header className="yk-page-header pr-header">
        <div className="yk-page-header-inner">
          <div className="yk-eyebrow">
            <span className="yk-eyebrow-dot" />
            <span>{t.eyebrow}</span>
          </div>
          <h1 className="yk-page-h1">
            {first}.
            <br />
            <span className="yk-gold">{headlineRest}</span>
          </h1>
          <p className="yk-page-sub">{notes.pitch}</p>
          <p className="pr-lead">{notes.packageExample}</p>
          <div className="pn-hero-ctas">
            <a href="#build" className="pr-tier-cta pr-cta-featured"><span>{t.ctaEstimate}</span><span className="yk-btn-arrow">→</span></a>
            <a href={demo} className="pr-tier-cta"><span>{t.ctaDemo}</span></a>
          </div>
        </div>
      </header>

      <section id="build" className="yk-section pr-build">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">01</span><span>{t.tagBuild}</span></div>
          <h2 className="yk-section-h2">{t.h2Build}</h2>
          <p className="pr-lead">{notes.quoteNote} {t.beyondIncluded(HOURLY_RATE)}</p>
          <BuildPicker />
        </div>
      </section>

      <section id="includes" className="yk-section">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">02</span><span>{t.tagIncludes}</span></div>
          <h2 className="yk-section-h2">{t.h2Includes}</h2>
          <p className="pr-lead">{notes.dashboardNote} {notes.tutorialNote}</p>
          <ul className="pr-includes">
            {notes.includes.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="pr-lead">{notes.helpHours} {notes.extraHelp}</p>
        </div>
      </section>

      <section id="plans" className="yk-section">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">03</span><span>{t.tagPlans}</span></div>
          <h2 className="yk-section-h2">{t.h2Plans}</h2>
          <p className="pr-lead"><strong>{notes.stayWithYou}</strong></p>
          <p className="pr-lead">{notes.annualNote} {t.quoteOnly}</p>
          <div className="pr-table-wrap">
            <table className="pr-table">
              <thead>
                <tr>
                  <th>{t.thKit}</th>
                  {SIZES.map((size) => <th key={size.id}>{sizeDisplayName(size.id, size.name, locale)}</th>)}
                </tr>
              </thead>
              <tbody>
                {KITS.map((kit) => (
                  <tr key={kit.id}>
                    <td>{kitDisplayName(kit, locale)}</td>
                    {SIZES.map((size) => (
                      <td key={size.id}>{locale === 'es' ? moneyLabelEs(kit.monthly[size.id], pickerCopy(locale), pickerCopy(locale).perMo) : moneyLabel(kit.monthly[size.id], '/mo')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="limits" className="yk-section">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">04</span><span>{t.tagLimits}</span></div>
          <h2 className="yk-section-h2">{t.h2Limits}</h2>
          <div className="pr-table-wrap">
            <table className="pr-table">
              <thead>
                <tr>
                  <th>{t.thLimit}</th>
                  {SIZES.map((size) => <th key={size.id}>{sizeDisplayName(size.id, size.name, locale)}</th>)}
                  <th>{t.thPast}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t.rowLogins}</td>
                  {SIZES.map((s) => <td key={s.id}>{s.seats}</td>)}
                  <td>{t.pastLogin}</td>
                </tr>
                <tr>
                  <td>{t.rowCapacity}</td>
                  {SIZES.map((s) => <td key={s.id}>{sizeCapacity(s.id, s.capacity, locale)}</td>)}
                  <td>{t.pastCapacity}</td>
                </tr>
                <tr>
                  <td>{t.rowSupport}</td>
                  {SIZES.map((s) => <td key={s.id}>{sizeSupport(s.id, s.support, locale)}</td>)}
                  <td>{t.pastSupport(HOURLY_RATE)}</td>
                </tr>
                <tr>
                  <td>{t.rowTexts}</td>
                  {SIZES.map((s) => <td key={s.id}>{t.segments(s.texts)}</td>)}
                  <td>{t.pastTexts}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="setup" className="yk-section">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">05</span><span>{t.tagSetup}</span></div>
          <h2 className="yk-section-h2">{t.h2Setup(formatUsd(299))}</h2>
          <div className="pr-setups">
            {SETUPS.map((s) => {
              const sx = setupDisplay(s.id, locale)
              return (
              <article key={s.id}>
                <h3>{sx?.name ?? s.name}</h3>
                <p className="pr-price">{locale === 'es' ? moneyLabelEs(s.price, pickerCopy(locale)) : moneyLabel(s.price)}</p>
                <p>{sx?.hours ?? s.hours}. {sx?.summary ?? s.summary}</p>
              </article>
              )
            })}
          </div>
        </div>
      </section>

      <section id="how" className="yk-section">
        <div className="yk-section-inner">
          <div className="yk-section-tag"><span className="yk-num">06</span><span>{t.tagHow}</span></div>
          <h2 className="yk-section-h2">{t.h2How}</h2>
          <ol className="pr-steps">
            {notes.steps.map((step, i) => (
              <li key={step.title}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
          <p className="pr-lead">{notes.passThrough}</p>
          <p className="pr-lead">{notes.refund} {t.cancelAnytime}</p>
          <p className="pr-lead"><Link href="#build">{t.footerEstimate}</Link> {t.footerOr} <Link href={demo}>{t.footerDemo}</Link></p>
        </div>
      </section>
    </SiteShell>
  )
}

const PAGE_CSS = `
  .pr-header { padding-bottom: 40px; }
  .pn-hero-ctas { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
  .pr-tier-cta {
    display: inline-flex; align-items: center; gap: 10px;
    border: 1px solid var(--line-strong); color: var(--cream);
    padding: 14px 20px; text-decoration: none; font-weight: 600;
  }
  .pr-cta-featured { background: var(--gold); color: var(--navy-deep); border-color: var(--gold); }
  .pr-lead { color: rgba(244,247,255,0.8); font-size: 17px; line-height: 1.65; max-width: 720px; margin: 12px 0 0; }
  .pr-includes { margin: 24px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
  .pr-includes li { padding: 14px 16px; border: 1px solid var(--line); }
  .pr-table-wrap { overflow-x: auto; margin-top: 24px; -webkit-overflow-scrolling: touch; }
  .pr-table { width: 100%; border-collapse: collapse; min-width: 640px; }
  .pr-table th, .pr-table td { text-align: left; padding: 12px 14px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .pr-table th { font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: var(--gold); }
  .pr-setups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 24px; }
  .pr-setups article { border: 1px solid var(--line); padding: 20px; }
  .pr-setups h3 { margin: 0 0 6px; font-size: 22px; }
  .pr-price { color: var(--gold); font-weight: 700; margin: 0 0 8px; }
  .pr-steps { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-top: 24px; }
  .pr-steps li { border: 1px solid var(--line); padding: 20px; }
  .pr-steps span { font-family: var(--font-display); font-size: 32px; color: var(--gold); }
  @media (max-width: 800px) {
    .pr-setups, .pr-steps { grid-template-columns: 1fr; }
  }

  .bp-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; align-items: start; margin-top: 28px; }
  .bp-card, .bp-summary-inner { border: 1px solid var(--line); padding: 22px; background: rgba(5,8,28,0.45); }
  .bp-card + .bp-card { margin-top: 16px; }
  .bp-card h3 { margin: 0 0 14px; font-size: 22px; }
  .bp-card h4 { margin: 22px 0 10px; font-size: 13px; letter-spacing: .12em; text-transform: uppercase; color: var(--gold); }
  .bp-chips { display: flex; flex-wrap: wrap; gap: 10px; }
  .bp-chip {
    appearance: none; text-align: left; cursor: pointer;
    border: 1px solid var(--line-strong); background: transparent; color: inherit;
    padding: 12px 14px; min-height: 44px; display: flex; flex-direction: column; gap: 2px;
    flex: 1 1 140px; max-width: 100%;
  }
  .bp-chip.on { border-color: var(--gold); box-shadow: inset 0 0 0 1px var(--gold); }
  .bp-chip.warn { opacity: .9; }
  .bp-chip small { color: rgba(244,247,255,0.7); font-size: 12px; }
  .bp-hint { margin: 14px 0 0; color: rgba(244,247,255,0.74); font-size: 14px; line-height: 1.55; }
  .bp-warn { margin: 12px 0 0; color: #f3d98b; font-size: 14px; }
  .bp-error { color: #ffb4b4; margin: 0; }
  .bp-check, .bp-item { display: flex; gap: 10px; align-items: flex-start; margin-top: 12px; cursor: pointer; }
  .bp-check input, .bp-item input { margin-top: 4px; flex: 0 0 auto; }
  .bp-items { display: grid; gap: 8px; }
  .bp-item { border: 1px solid var(--line); padding: 12px; margin-top: 0; }
  .bp-item.on { border-color: var(--gold); }
  .bp-item span { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .bp-item em { font-style: normal; color: var(--gold); font-size: 13px; }
  .bp-item small { color: rgba(244,247,255,0.72); font-size: 13px; line-height: 1.45; }
  .bp-extras { display: flex; flex-wrap: wrap; gap: 16px; margin: 8px 0 8px; }
  .bp-extras label { display: flex; flex-direction: column; gap: 6px; font-size: 14px; }
  .bp-extras input, .bp-form input, .bp-form textarea {
    background: rgba(255,255,255,0.04); border: 1px solid var(--line-strong);
    color: inherit; padding: 12px; min-height: 44px; width: 100%; max-width: 220px;
  }
  .bp-form { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 16px; }
  .bp-form label { display: flex; flex-direction: column; gap: 6px; font-size: 14px; }
  .bp-form label.wide, .bp-form .bp-error, .bp-form .bp-submit { grid-column: 1 / -1; }
  .bp-form input, .bp-form textarea { max-width: none; }
  .bp-submit {
    display: inline-flex; justify-content: center; align-items: center;
    background: var(--gold); color: var(--navy-deep); border: 0; padding: 14px 18px;
    font-weight: 700; cursor: pointer; text-decoration: none; width: 100%; min-height: 48px;
  }
  .bp-submit:disabled { opacity: .6; cursor: wait; }
  .bp-summary { position: sticky; top: 88px; }
  .bp-kicker { font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: var(--gold); margin: 0 0 6px; }
  .bp-head { margin: 0 0 16px; font-size: 16px; }
  .bp-totals { display: grid; gap: 12px; margin-bottom: 12px; }
  .bp-totals div { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .bp-totals strong { font-size: 22px; }
  .bp-lines { list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 8px; }
  .bp-lines li { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 13px; border-bottom: 1px solid var(--line); padding-bottom: 8px; }
  .bp-jump { margin-top: 16px; }
  .bp-thanks h3 { margin-top: 0; }
  @media (max-width: 980px) {
    .bp-grid { grid-template-columns: 1fr; }
    .bp-summary { position: static; }
    .bp-form { grid-template-columns: 1fr; }
    .bp-summary-inner { position: sticky; bottom: 0; z-index: 5; }
  }
`
