import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MenuProps, SiteDoc, type SiteDoc as Doc } from '@yakini/site-schema'
import { SiteView, type RenderContext } from './index'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSiteDoc } from '@yakini/site-schema'

/**
 * Menu extras: sizes, availability labels, coming-soon items, section notes and pick-one groups.
 * They are optional and generic (any food truck or restaurant), and a menu that does not use them
 * renders exactly as it always has.
 */
const base = JSON.parse(readFileSync(join(__dirname, '..', '..', 'site-schema', 'fixtures', 'v2', 'food-truck-every-section.json'), 'utf8'))

type Loose = { heading: string; categories: { name: string; note: string; choices: Record<string, unknown>[]; items: Record<string, unknown>[] }[] }
const menuProps: Loose = {
  heading: 'Menu',
  categories: [{
    name: 'Bowls',
    note: 'Every bowl comes with the choices below.',
    choices: [
      { label: 'Rice', pick: 'one', options: [{ name: 'White rice' }, { name: 'Red rice' }] },
      { label: 'Toppings', pick: 'any', options: [{ name: 'Limes' }, { name: 'Onion' }] },
      { label: 'Sauce', pick: 'one', default: 'Mild', options: [{ name: 'Mild', description: 'The default.' }, { name: 'Hot' }] },
    ],
    items: [
      { name: 'Classic', description: 'The everyday one.', prices: [{ label: 'Small', price: '$8' }, { label: 'Large', price: '$11' }] },
      { name: 'Weekend special', price: '$12', availability: 'Weekends' },
      { name: 'Canned drinks', description: 'Needs a permit first.', comingSoon: true, },
    ],
  }],
}

function docWith(variant: 'cards' | 'columns' | 'editorial', props: unknown): Doc {
  const doc = structuredClone(loadSiteDoc(base).doc)
  const menu = doc.pages.flatMap((p) => p.sections).find((s) => s.type === 'menu')!
  menu.variant = variant as never
  menu.props = JSON.parse(JSON.stringify(props))
  return SiteDoc.parse(doc)
}
function html(doc: Doc, mode: RenderContext['mode'] = 'live'): string {
  const page = doc.pages.find((p) => p.sections.some((s) => s.type === 'menu'))!
  const ctx: RenderContext = { doc, page, mode, hrefForPage: (p) => `/${p.slug}`, image: () => null, formAction: () => null, reportUrl: null, today: null }
  return renderToStaticMarkup(<SiteView ctx={ctx} />)
}

describe('menu extras: schema', () => {
  it('accepts sizes, availability, coming soon, notes and choice groups', () => {
    expect(MenuProps.safeParse(menuProps).success).toBe(true)
  })
  it('refuses a price and a list of sizes on the same dish', () => {
    const bad = structuredClone(menuProps)
    bad.categories[0].items[0].price = '$8'
    expect(MenuProps.safeParse(bad).success).toBe(false)
  })
  it('refuses a default that is not one of the options, and a default on a pick-any group', () => {
    const wrong = structuredClone(menuProps)
    wrong.categories[0].choices[2].default = 'Medium'
    expect(MenuProps.safeParse(wrong).success).toBe(false)
    const any = structuredClone(menuProps)
    any.categories[0].choices[1].default = 'Limes'
    expect(MenuProps.safeParse(any).success).toBe(false)
  })
  it('still accepts every older menu (all new fields are optional)', () => {
    expect(MenuProps.safeParse({ heading: 'Menu', categories: [{ name: 'Tacos', items: [{ name: 'Al pastor', price: '$4' }] }] }).success).toBe(true)
  })
})

describe('menu extras: render', () => {
  for (const variant of ['cards', 'columns', 'editorial'] as const) {
    it(`${variant}: sizes, labels, notes and choice groups show; coming soon has no price`, () => {
      const out = html(docWith(variant, menuProps))
      expect(out).toContain('Every bowl comes with the choices below.')
      expect(out).toMatch(/Small<\/span> <span class="ys-price">\$8/)
      expect(out).toMatch(/Large<\/span> <span class="ys-price">\$11/)
      expect(out).toContain('Weekends')
      expect(out).toContain('Coming soon')
      expect(out).toContain('Needs a permit first.')
      for (const text of ['Rice', 'pick one', 'Toppings', 'pick any', 'Red rice', 'Limes', 'Mild', ' · default', 'The default.']) expect(out, text).toContain(text)
      // The coming-soon dish shows no price; the weekend dish keeps its single price.
      const soon = out.slice(out.indexOf('Canned drinks'))
      expect(soon.slice(0, soon.indexOf('Needs a permit first.'))).not.toContain('ys-price')
      expect(out).toContain('$12')
    })
  }

  it('only the default option is marked default, and only on a pick-one group', () => {
    const out = html(docWith('cards', menuProps))
    expect(out.match(/ · default/g)?.length).toBe(1)
  })

  it('a menu without the new fields draws none of the new elements', () => {
    const out = html(docWith('cards', { heading: 'Menu', categories: [{ name: 'Tacos', items: [{ name: 'Al pastor', price: '$4', description: 'Pork and pineapple.' }] }] }))
    expect(out).not.toContain('ys-mx-')
    expect(out).toContain('Al pastor')
  })
})
