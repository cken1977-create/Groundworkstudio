import Image from 'next/image'
import { BOWL_BASE, BOWL_STYLES, COMBOS, DRINKS, EXTRAS, PRICE_NOTE, SAUCE_SWAP_NOTE, SIZES, TOSS, usd, type PricedItem } from '@/config/menu'

export function MenuStyles() {
  return (
    <style>{`
      .mn-styles { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin-top: 28px; }
      .mn-style { border: 1px solid var(--brand-border); border-radius: 18px; overflow: hidden; background: #252321; display: flex; flex-direction: column; }
      .mn-style-img { position: relative; aspect-ratio: 4 / 3; background: #111; }
      .mn-style-body { padding: 18px 20px 22px; }
      .mn-style h3 { font-size: 24px; text-transform: uppercase; letter-spacing: .02em; margin-bottom: 6px; }
      .mn-sauce { margin-top: 10px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--brand-primary); }
      .mn-sizes { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 18px; }
      .mn-size { border: 1px solid var(--brand-primary); border-radius: 14px; padding: 12px 18px; min-width: 150px; }
      .mn-size b { font-family: var(--font-display); font-size: 28px; color: var(--brand-primary); display: block; }
      .mn-cols { display: grid; gap: 8px 56px; margin-top: 36px; }
      @media (min-width: 900px) { .mn-cols { grid-template-columns: 1fr 1fr; } }
      .mn-group h3 { font-size: 26px; text-transform: uppercase; letter-spacing: .03em; margin: 24px 0 4px; }
      .mn-bar { width: 44px; height: 3px; background: var(--brand-primary); margin: 8px 0; }
      .mn-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; padding: 14px 0; border-bottom: 1px solid rgba(250,235,216,.1); }
      .mn-row .n { font-weight: 700; font-size: 17px; }
      .mn-row .d { font-size: 14px; color: var(--brand-muted); margin-top: 4px; }
      .mn-row .p { font-family: var(--font-display); font-size: 22px; font-weight: 600; color: var(--brand-primary); white-space: nowrap; }
      .mn-note { margin-top: 14px; font-size: 14px; color: var(--brand-muted); border-left: 3px solid var(--brand-primary); padding-left: 12px; line-height: 1.6; }
    `}</style>
  )
}

export function StyleCards({ priorityFirst = false }: { priorityFirst?: boolean }) {
  return (
    <div className="mn-styles">
      {BOWL_STYLES.map((s, i) => (
        <article className="mn-style" key={s.id} id={s.id}>
          <div className="mn-style-img">
            <Image src={s.photo} alt={s.photoAlt} fill sizes="(min-width: 1100px) 270px, (min-width: 560px) 50vw, 100vw" priority={priorityFirst && i === 0} style={{ objectFit: 'cover' }} />
          </div>
          <div className="mn-style-body">
            <h3>{s.name}</h3>
            <p className="pc-muted" style={{ lineHeight: 1.5 }}>{s.blurb}</p>
            <div className="mn-sauce">Sauce · {s.sauce}</div>
          </div>
        </article>
      ))}
    </div>
  )
}

export function SizePicker() {
  return (
    <div className="mn-sizes">
      {SIZES.map(s => (
        <div className="mn-size" key={s.name}>
          <span style={{ fontWeight: 700 }}>{s.name}</span>
          <b>{usd(s.price)}</b>
          <span className="pc-muted" style={{ fontSize: 13 }}>{s.detail}</span>
        </div>
      ))}
    </div>
  )
}

function Group({ title, items }: { title: string; items: PricedItem[] }) {
  return (
    <section className="mn-group" aria-label={title}>
      <h3>{title}</h3>
      <div className="mn-bar" />
      {items.map(it => (
        <div className="mn-row" key={it.name}>
          <div>
            <div className="n">{it.name}</div>
            {it.detail && <div className="d">{it.detail}</div>}
          </div>
          <div className="p">{usd(it.price)}</div>
        </div>
      ))}
    </section>
  )
}

export function FullMenu() {
  return (
    <>
      <p className="mn-note">Every bowl: {BOWL_BASE} {SAUCE_SWAP_NOTE}</p>
      <SizePicker />
      <StyleCards priorityFirst />
      <div className="mn-cols">
        <div>
          <Group title="Chixn Toss" items={[TOSS]} />
          <Group title="Extras" items={EXTRAS} />
        </div>
        <div>
          <Group title="Drinks" items={DRINKS} />
          <Group title="Combos" items={COMBOS} />
        </div>
      </div>
      <p className="mn-note" style={{ marginTop: 28 }}>{PRICE_NOTE}</p>
    </>
  )
}
