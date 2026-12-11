import type { SectionOf } from '@yakini/site-schema'
import { Txt } from '../context'

/**
 * Menu extras (sizes, availability labels, coming-soon items, section notes, pick-one groups).
 * Shared by every menu variant. Everything here renders only when the owner filled the field in,
 * so a menu without these fields draws exactly what it always has. Server components, no client
 * JavaScript; the styles are in variants/menu-options.css.
 */
type MenuProps = SectionOf<'menu'>['props']
export type MenuCategory = MenuProps['categories'][number]
export type MenuEntry = MenuCategory['items'][number]

/** "Coming soon" has no price; otherwise one price, or one price per size. */
export function MenuPriceView({ it }: { it: MenuEntry }) {
  if (it.comingSoon) return null
  if (it.prices?.length) {
    return (
      <span className="ys-mx-prices">
        {it.prices.map((p, i) => (
          <span key={i} className="ys-mx-size"><span className="ys-mx-size-label"><Txt>{p.label}</Txt></span> <span className="ys-price"><Txt>{p.price}</Txt></span></span>
        ))}
      </span>
    )
  }
  return it.price ? <span className="ys-price"><Txt>{it.price}</Txt></span> : null
}

/** Small labels next to a dish: when it runs, and "Coming soon". */
export function MenuBadges({ it }: { it: MenuEntry }) {
  if (!it.availability && !it.comingSoon) return null
  return (
    <ul className="ys-mx-badges" aria-label="Availability">
      {it.availability ? <li className="ys-mx-badge"><Txt>{it.availability}</Txt></li> : null}
      {it.comingSoon ? <li className="ys-mx-badge is-soon">Coming soon</li> : null}
    </ul>
  )
}

export const menuItemClass = (it: MenuEntry) => (it.comingSoon ? ' ys-mx-soon' : '')

/** The section's own line and the pick-one / pick-any groups every item in it comes with. */
export function MenuCategoryExtras({ cat, id }: { cat: MenuCategory; id: string }) {
  if (!cat.note && !cat.choices?.length) return null
  return (
    <div className="ys-mx-cat">
      {cat.note ? <p className="ys-mx-cat-note"><Txt>{cat.note}</Txt></p> : null}
      {cat.choices?.length ? (
        <div className="ys-mx-groups" role="group" aria-label={`Every ${cat.name} comes with`}>
          {cat.choices.map((g, gi) => (
            <section key={gi} className="ys-mx-group" aria-labelledby={`${id}-g${gi}`}>
              <h4 id={`${id}-g${gi}`} className="ys-mx-group-label"><Txt>{g.label}</Txt> <span className="ys-mx-pick">{g.pick === 'one' ? 'pick one' : 'pick any'}</span></h4>
              <ul className="ys-mx-options">
                {g.options.map((o, oi) => (
                  <li key={oi} className={`ys-mx-option${g.default === o.name ? ' is-default' : ''}`}>
                    <span className="ys-mx-option-name"><Txt>{o.name}</Txt>{g.default === o.name ? <span className="ys-mx-default"> · default</span> : null}</span>
                    {o.description ? <span className="ys-mx-option-desc"><Txt>{o.description}</Txt></span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  )
}
