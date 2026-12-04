
'use client'

import { useMemo, useState, FormEvent } from 'react'
import {
  CATALOG,
  WEBSITE_TYPES,
  KITS,
  QUOTE_NOTE,
  SETUPS,
  SIZES,
  describeBuild,
  estimateBuild,
  formatUsd,
  itemPriceLabel as itemPriceLabelEn,
  moneyLabel,
  type KitId,
  type SetupId,
  type Kit,
  type SizeId,
} from '@/lib/pricing'
import { usePathname } from 'next/navigation'
import { localeFromPath } from '@/lib/i18n/locale'
import {
  catalogDisplay,
  estimateSummaryLocalized,
  itemPriceLabelLocalized,
  kitCapacity,
  kitDisplayName,
  moneyLabelEs,
  pickerCopy,
  pricingNotes,
  setupDisplay,
  sizeDisplayName,
  sizeSupport,
  websiteTypeName,
} from '@/lib/i18n/pricing-copy'
import { complianceIncluded } from '@/lib/pricing'

const ITEM_GROUP_IDS = ['website', 'addon', 'service', 'marketing', 'academy'] as const


function displayLineLabel(label: string, locale: ReturnType<typeof localeFromPath>, kit: Kit | undefined, size: { id: SizeId; name: string }) {
  if (locale !== 'es') return label
  const t = pickerCopy('es')
  if (kit && label === `${kit.name}, ${size.name}`) return `${kitDisplayName(kit, 'es')}, ${sizeDisplayName(size.id, size.name, 'es')}`
  const seats = label.match(/^(\d+) extra staff login/)
  if (seats) return `${seats[1]} acceso${seats[1] === '1' ? '' : 's'} extra del equipo`
  const locs = label.match(/^(\d+) extra location/)
  if (locs) return `${locs[1]} sucursal${locs[1] === '1' ? '' : 'es'} extra`
  for (const item of CATALOG) {
    if (label === item.name) return catalogDisplay(item, 'es').name
    if (label === `${item.name} (included in your kit)`) return `${catalogDisplay(item, 'es').name} (${t.includedInKit.toLowerCase()})`
  }
  for (const s of SETUPS) {
    if (label === s.name) return setupDisplay(s.id, 'es')?.name ?? label
  }
  return label
}

export function BuildPicker() {
  const locale = localeFromPath(usePathname() || '/')
  const t = pickerCopy(locale)
  const notes = pricingNotes(locale)
  const [kitId, setKitId] = useState<KitId | undefined>(undefined)
  const [sizeId, setSizeId] = useState<SizeId>('small')
  const [setupId, setSetupId] = useState<SetupId>('standard')
  const [items, setItems] = useState<string[]>([])
  const [rush, setRush] = useState(false)
  const [extraSeats, setExtraSeats] = useState(0)
  const [annual, setAnnual] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [company, setCompany] = useState('')
  const [website, setWebsite] = useState('')
  const [websiteType, setWebsiteType] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const sel = useMemo(
    () => ({ kitId, sizeId, setupId, items, rush, extraSeats, annual, websiteType: items.includes('website-simple') ? websiteType || undefined : undefined }),
    [kitId, sizeId, setupId, items, rush, extraSeats, annual, websiteType],
  )
  const estimate = useMemo(() => estimateBuild(sel), [sel])
  const kit = KITS.find((k) => k.id === kitId)
  const size = SIZES.find((s) => s.id === sizeId)!

  const toggle = (id: string) => {
    setItems((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))
  }

  const prefix = estimate.hasFrom || estimate.hasQuote ? t.from : ''

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!name.trim()) return setError(t.errName)
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(t.errEmail)
    if (!kitId) return setError(t.errKit)
    setSubmitting(true)
    try {
      const message = [describeBuild(sel, estimate, { phone, website }), note.trim() ? `Customer note:\n${note.trim()}` : '']
        .filter(Boolean)
        .join('\n\n')
      const service = kit
        ? `Kit quote: ${kit.name}${size ? ` · ${size.name}` : ''}`
        : 'Kit quote'
      const budget = `${prefix}${formatUsd(estimate.setup)} setup, ${estimate.hasQuote && !estimate.monthly ? 'monthly quoted' : `${prefix}${formatUsd(estimate.monthly)}/mo`}${estimate.monthly ? `, or ${formatUsd(estimate.annual)}/yr` : ''} (estimate)`
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim() || null,
          service,
          budget,
          message,
          source: 'pricing-build',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send your build.')
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errSend)
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div className="bp-card bp-thanks" role="status">
        <h3>{t.thanksTitle}</h3>
        <p>{t.thanksBody}</p>
        <p className="bp-est-line">{locale === 'es' ? estimateSummaryLocalized(locale, estimate) : estimate.summary}</p>
      </div>
    )
  }

  return (
    <div className="bp">
      <div className="bp-grid">
        <div className="bp-main">
          <section className="bp-card">
            <h3>{t.chooseKit}</h3>
            <div className="bp-chips">
              {KITS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`bp-chip ${kitId === k.id ? 'on' : ''} ${!k.ready ? 'warn' : ''}`}
                  onClick={() => setKitId(k.id)}
                >
                  <span>{kitDisplayName(k, locale)}</span>
                  {k.group === 'quote' ? <small>{t.quote}</small> : <small>{t.fromMo(formatUsd(k.monthly.small.amount))}</small>}
                  {!k.ready ? <small>{t.notSold}</small> : null}
                </button>
              ))}
            </div>
          </section>

          <section className="bp-card">
            <h3>{t.chooseSize}</h3>
            <div className="bp-chips bp-sizes">
              {SIZES.map((s) => (
                <button key={s.id} type="button" className={`bp-chip ${sizeId === s.id ? 'on' : ''}`} onClick={() => setSizeId(s.id)}>
                  <span>{sizeDisplayName(s.id, s.name, locale)}</span>
                  <small>
                    {kit && kit.group !== 'quote' ? (locale === 'es' ? moneyLabelEs(kit.monthly[s.id], t, t.perMo) : moneyLabel(kit.monthly[s.id], '/mo')) : kit ? t.quote : t.pickKit}
                  </small>
                  <small>{t.loginsCapacity(s.seats, locale === 'es' ? (kit ? kitCapacity(kit.id, s.id, kit.capacity[s.id], locale) : s.capacity) : s.capacity)}</small>
                </button>
              ))}
            </div>
            {kit ? (
              <p className="bp-hint">
                {t.sizeHint(sizeDisplayName(size.id, size.name, locale), kitDisplayName(kit, locale), kitCapacity(kit.id, size.id, kit.capacity[size.id], locale), sizeSupport(size.id, size.support, locale), size.seats, size.texts.toLocaleString(locale === 'es' ? 'es-MX' : 'en-US'))}
              </p>
            ) : (
              <p className="bp-hint">{t.sizeHintEmpty}</p>
            )}
            {!kit?.ready && kit ? (
              <p className="bp-warn">{t.kitNotReady}</p>
            ) : null}
          </section>

          <section className="bp-card">
            <h3>{t.chooseSetup}</h3>
            <div className="bp-chips bp-setups">
              {SETUPS.map((s) => (
                <button key={s.id} type="button" className={`bp-chip ${setupId === s.id ? 'on' : ''}`} onClick={() => setSetupId(s.id)}>
                  <span>{setupDisplay(s.id, locale)?.name ?? s.name}</span>
                  <small>{locale === 'es' ? moneyLabelEs(s.price, t) : moneyLabel(s.price)}</small>
                  <small>{setupDisplay(s.id, locale)?.hours ?? s.hours}</small>
                </button>
              ))}
            </div>
            <p className="bp-hint">{t.setupHint}</p>
            <label className="bp-check">
              <input type="checkbox" checked={rush} onChange={(e) => setRush(e.target.checked)} />
              <span>{t.rush}</span>
            </label>
          </section>

          <section className="bp-card">
            <h3>{t.addServices}</h3>
            <p className="bp-hint">{notes.dashboardNote} {notes.tutorialNote}</p>
            <div className="bp-extras">
              <label>
                {t.extraLogins}
                <input type="number" min={0} max={40} value={extraSeats} onChange={(e) => setExtraSeats(Math.max(0, Number(e.target.value) || 0))} />
              </label>
            </div>
            {ITEM_GROUP_IDS.map((groupId) => (
              <div key={groupId} className="bp-group">
                <h4>{t.groups[groupId]}</h4>
                <div className="bp-items">
                  {CATALOG.filter((item) => item.group === groupId && item.picker !== false).map((item) => {
                    const checked = items.includes(item.id)
                    const shown = catalogDisplay(item, locale)
                    const included = item.id === 'compliance' && complianceIncluded(kitId)
                    const price = locale === 'es' ? itemPriceLabelLocalized(item, locale, included) : itemPriceLabelEn(item, kitId)
                    return (
                      <label key={item.id} className={`bp-item ${checked ? 'on' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggle(item.id)} />
                        <span>
                          <strong>{shown.name}</strong>
                          <em>{price}</em>
                          <small>{shown.summary}</small>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
            ))}
            {items.includes('website-simple') ? (
              <div className="bp-group">
                <h4>{t.chooseWebsiteType}</h4>
                <p className="bp-hint">{t.websiteTypeHint}</p>
                <div className="bp-chips">
                  {WEBSITE_TYPES.map((wt) => (
                    <button key={wt.id} type="button" className={`bp-chip ${websiteType === wt.id ? 'on' : ''}`} onClick={() => setWebsiteType(wt.id)}>
                      <span>{websiteTypeName(wt.id, wt.name, locale)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="bp-card" id="send-quote">
            <h3>{t.sendTitle}</h3>
            <p className="bp-hint">{notes.quoteNote} {t.sendHint}</p>
            <form className="bp-form" onSubmit={submit}>
              <label>{t.name}<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
              <label>{t.email}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
              <label>{t.phone}<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" /></label>
              <label>{t.business}<input value={company} onChange={(e) => setCompany(e.target.value)} autoComplete="organization" /></label>
              <label className="wide">{t.website}<input value={website} onChange={(e) => setWebsite(e.target.value)} autoComplete="url" /></label>
              <label className="wide">{t.note}<textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} /></label>
              {error ? <p className="bp-error" role="alert">{error}</p> : null}
              <button type="submit" className="bp-submit" disabled={submitting}>{submitting ? t.sending : t.send}</button>
            </form>
          </section>
        </div>

        <aside className="bp-summary" aria-live="polite">
          <div className="bp-summary-inner">
            <p className="bp-kicker">{t.yourEstimate}</p>
            <p className="bp-head">{notes.headline}</p>
            <p className="bp-hint">{notes.packageExample}</p>
            <div className="bp-totals">
              <div>
                <span>{t.estimatedSetup}</span>
                <strong>{prefix}{formatUsd(estimate.setup)}</strong>
              </div>
              <div>
                <span>{annual ? t.estimatedYearly : t.estimatedMonthly}</span>
                <strong>{estimate.hasQuote && !estimate.monthly ? t.quote : `${prefix}${formatUsd(annual ? estimate.annual : estimate.monthly)}${annual ? t.perYr : t.perMo}`}</strong>
              </div>
            </div>
            <label className="bp-check">
              <input type="checkbox" checked={annual} onChange={(e) => setAnnual(e.target.checked)} />
              <span>{notes.annualNote}</span>
            </label>
            {estimate.monthly && !annual ? <p className="bp-hint">{t.annualWouldBe(formatUsd(estimate.annual))}</p> : null}
            <ul className="bp-lines">
              {estimate.lines.map((l) => (
                <li key={l.label}>
                  <span>{displayLineLabel(l.label, locale, kit, size)}</span>
                  <span>
                    {l.setup ? `${l.kind === 'from' ? t.fromLower : ''}${formatUsd(l.setup)}` : ''}
                    {l.setup && l.monthly ? ' + ' : ''}
                    {l.monthly ? `${l.kind === 'from' ? t.fromLower : ''}${formatUsd(l.monthly)}${t.perMo}` : l.kind === 'quote' && !l.setup && !l.monthly ? t.quote : ''}
                  </span>
                </li>
              ))}
            </ul>
            <p className="bp-hint">{notes.quoteNote} {t.outside}</p>
            <a className="bp-submit bp-jump" href="#send-quote">{t.jump}</a>
          </div>
        </aside>
      </div>
    </div>
  )
}
