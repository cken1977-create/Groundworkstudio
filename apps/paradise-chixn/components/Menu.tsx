import Image from 'next/image'
import {
  BOWL_BASE,
  BOWL_STYLES,
  COMBOS,
  COMING_SOON_DRINKS,
  DRINKS,
  EXTRAS,
  FAMILY_PACK,
  SECTION_PHOTOS,
  PRICE_NOTE,
  SAUCE_SWAP_NOTE,
  SIGNATURE_SAUCES,
  SIDES,
  SIZES,
  TOSS,
  WEEKEND_ITEMS,
  WEEKEND_PRICES,
  WEEKEND_STYLES,
  YOGURT_SAUCES,
  usd,
  type BowlStyle,
  type PricedItem,
} from '@/config/menu'
import { photo, type MenuPhoto } from '@/config/photos'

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
      .mn-thumb { position: relative; flex: 0 0 76px; width: 76px; height: 76px; border-radius: 12px; overflow: hidden; background: #111; }
      .mn-photo { position: relative; border-radius: 16px; overflow: hidden; background: #111; margin: 10px 0 6px; }
      .mn-intro { display: grid; gap: 24px; align-items: center; }
      @media (min-width: 900px) { .mn-intro { grid-template-columns: 1.1fr 1fr; } }
      .mn-note { margin-top: 14px; font-size: 14px; color: var(--brand-muted); border-left: 3px solid var(--brand-primary); padding-left: 12px; line-height: 1.6; }
    `}</style>
  )
}

export function StyleCards({ styles = BOWL_STYLES, priorityFirst = false }: { styles?: BowlStyle[]; priorityFirst?: boolean }) {
  return (
    <div className="mn-styles">
      {styles.map((s, i) => (
        <article className="mn-style" key={s.id} id={s.id}>
          <div className="mn-style-img">
            <Image src={s.photo.src} alt={s.photo.alt} fill sizes="(min-width: 1100px) 270px, (min-width: 560px) 50vw, 100vw" priority={priorityFirst && i === 0} style={{ objectFit: 'cover' }} />
          </div>
          <div className="mn-style-body">
            <h3>{s.name}</h3>
            {s.weekend && <div className="pc-soon" style={{ margin: '0 0 8px' }}>Weekends</div>}
            <p className="pc-muted" style={{ lineHeight: 1.5 }}>{s.blurb}</p>
            <div className="mn-sauce">Sauce · {s.sauce}</div>
            <div className="mn-sauce" style={{ marginTop: 4 }}>Yogurt · {s.yogurt}</div>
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

export function MenuImage({ photo: p, sizes = '(min-width: 900px) 520px, 100vw', priority, aspect = '4 / 3' }: { photo: MenuPhoto; sizes?: string; priority?: boolean; aspect?: string }) {
  return (
    <div className="mn-photo" style={{ aspectRatio: aspect }}>
      <Image src={p.src} alt={p.alt} fill sizes={sizes} priority={priority} style={{ objectFit: 'cover' }} />
    </div>
  )
}

function Group({ title, items, note, priceFor }: { title: string; items: PricedItem[]; note?: string; priceFor?: (item: PricedItem) => string }) {
  return (
    <section className="mn-group" aria-label={title}>
      <h3>{title}</h3>
      <div className="mn-bar" />
      {items.map(it => (
        <div className="mn-row" key={it.name}>
          <div className="mn-thumb">
            <Image src={photo(it.id).src} alt={photo(it.id).alt} fill sizes="76px" style={{ objectFit: 'cover' }} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="n">{it.name}</div>
            {it.detail && <div className="d">{it.detail}</div>}
          </div>
          <div className="p">{priceFor ? priceFor(it) : usd(it.price)}</div>
        </div>
      ))}
      {note && <p className="mn-note">{note}</p>}
    </section>
  )
}

export function FullMenu() {
  return (
    <>
      <div className="mn-intro">
        <div>
          <p className="mn-note">Every bowl: {BOWL_BASE} {SAUCE_SWAP_NOTE}</p>
          <SizePicker />
        </div>
        <MenuImage photo={SECTION_PHOTOS.bowl} priority />
      </div>
      <StyleCards priorityFirst />
      <div className="mn-cols">
        <div>
          <Group title="Yogurt sauces" items={YOGURT_SAUCES.map(y => ({ id: y.id, name: y.name, detail: y.blurb, price: 0 }))} priceFor={() => 'Included'} note="Default is Smoked Pecan. Extra 2 oz cup is $2." />
          <Group title="Sides" items={SIDES} />
          <Group
            title="Weekends"
            items={WEEKEND_ITEMS}
            priceFor={it => {
              const p = WEEKEND_PRICES[it.id as keyof typeof WEEKEND_PRICES]
              return p ? `${usd(p.regular)} / ${usd(p.big)}` : usd(it.price)
            }}
            note="These two stay on the menu with the other styles and run as weekend specials."
          />
        </div>
        <div>
          <Group title="Chixn Toss" items={[TOSS]} />
          <Group title="Extras" items={EXTRAS} note={`Signature sauces: ${SIGNATURE_SAUCES.join(' · ')}.`} />
          <Group
            title="Drinks"
            items={DRINKS}
            note={COMING_SOON_DRINKS.map(d => `${d.name}: ${d.detail}`).join(' ')}
          />
          <Group title="Combos" items={[...COMBOS, FAMILY_PACK]} />
        </div>
      </div>
      <p className="mn-note" style={{ marginTop: 28 }}>{PRICE_NOTE}</p>
    </>
  )
}

export { WEEKEND_STYLES }
