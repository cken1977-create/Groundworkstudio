import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { lintCopy } from '@yakini/ai'
import { BUILDER_KITS } from '@yakini/kits'
import type { SiteDoc } from '@yakini/site-schema'
import { buildTenantFiles, tenantAssetId, type TenantFiles } from '@/lib/tenant/build'
import { MENU, DEFAULT_YOGURT, SIGNATURE_SAUCES, YOGURTS, PRICE_NOTE } from '../../tenants/paradise-chixn/menu'
import { PHOTOS, PHOTO_ITEMS, SLUG, tenant } from '../../tenants/paradise-chixn/tenant'

/**
 * Paradise Chixn is generated from the food truck kit. These are the launch checks (the 17 that
 * guarded the standalone app in PR #169, ported to the generated site) plus checks that the
 * committed website folder is current and that the kit's own sample photos never leak in.
 */
const app = process.cwd()
const repo = resolve(app, '..', '..')
const out = join(repo, 'sites', SLUG)
let built: { files: TenantFiles; doc: SiteDoc; pages: string[]; photos: { id: string; file: string }[] }

beforeAll(async () => {
  const ready = existsSync(join(app, '.site-renderer', 'render.cjs')) && existsSync(join(app, 'public', '_site-assets', 'site.css'))
  if (!ready) execSync('npm run build:site', { cwd: app, stdio: 'ignore' })
  built = await buildTenantFiles(tenant, { host: null, indexable: false })
}, 180_000)

type Menu = Extract<SiteDoc['pages'][number]['sections'][number], { type: 'menu' }>
const menu = (): Menu => built.doc.pages.flatMap((p) => p.sections).find((s) => s.type === 'menu') as Menu
const cat = (name: string) => menu().props.categories.find((c) => c.name === name)!
const item = (name: string) => menu().props.categories.flatMap((c) => c.items).find((i) => i.name === name)!
const html = () => built.pages.map((slug) => String(built.files.get('site/pages.json') && JSON.parse(String(built.files.get('site/pages.json'))).pages[slug])).join('\n')
/** What a visitor can read: page text with tags, style blocks and scripts removed. */
const visible = () => html().replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ')
const sizes = (name: string) => item(name).prices!.map((p) => `${p.label}=${p.price}`)

describe('Paradise Chixn: the master menu', () => {
  it('1. all six styles are on the menu, in order', () => {
    expect(cat('Chixn Bowls').items.map((i) => i.name)).toEqual(['Mojo', 'Green Chile Lemon Pepper', 'BBQ', 'Jerk', 'Southern Creole', 'Chicken & Andouille Jambalaya'])
  })

  it('2. four signature sauces plus three yogurt sauces that do not overlap, Smoked Pecan the default', () => {
    expect(cat('Signature sauces').items.map((i) => i.name)).toEqual(['Texas Tea', 'Green Chile Lemon Pepper', 'Blueberry BBQ', 'Jerk Honey Butter'])
    expect(cat('Yogurt sauces').items.map((i) => i.name)).toEqual(['Smoked Pecan Yogurt', 'Toasted Pepita Green Chile', 'Benne Seed Creole'])
    expect(new Set([...SIGNATURE_SAUCES, ...YOGURTS.map((y) => y.name)]).size).toBe(7)
    const yogurt = cat('Chixn Bowls').choices!.find((c) => c.label.startsWith('Yogurt'))!
    expect(yogurt.pick).toBe('one')
    expect(yogurt.default).toBe(DEFAULT_YOGURT)
    expect(DEFAULT_YOGURT).toBe('Smoked Pecan Yogurt')
    expect(yogurt.options.map((o) => o.name)).toContain(DEFAULT_YOGURT)
  })

  it('3. prices match the owner menu card, with both bowl sizes', () => {
    for (const n of ['Mojo', 'Green Chile Lemon Pepper', 'BBQ', 'Jerk', 'Southern Creole']) expect(sizes(n)).toEqual(['Regular · 5 oz=$10', 'Big · 6 oz=$13'])
    expect(sizes('Chicken & Andouille Jambalaya')).toEqual(['Regular · 5 oz=$13', 'Big · 6 oz=$16'])
    expect(item('Chixn Toss').price).toBe('$10')
    expect(item('Extra signature sauce').price).toBe('$1')
    expect(item('Extra yogurt sauce').price).toBe('$2')
    expect(item('Extra chixn').price).toBe('$3')
    expect(item('Creole Street Corn').price).toBe('$6')
    for (const d of cat('Cold cups').items.filter((i) => !i.comingSoon)) expect(d.price, d.name).toBe('$4')
    expect(item('Regular combo').price).toBe('$13')
    expect(item('Big combo').price).toBe('$16')
    expect(item('Family pack').price).toBe('$40')
    expect(visible()).toContain(PRICE_NOTE)
  })

  it('4. weekends: Creole and jambalaya stay on the menu, tagged as weekend specials', () => {
    const weekend = cat('Chixn Bowls').items.filter((i) => i.availability === 'Weekends').map((i) => i.name)
    expect(weekend).toEqual(['Southern Creole', 'Chicken & Andouille Jambalaya'])
    expect(visible()).toMatch(/Southern Creole[^]*Weekends/)
  })

  it('5. combos save $1 against a bowl plus a drink', () => {
    expect(item('Regular combo').price).toBe('$13') // 10 + 4 - 1
    expect(item('Big combo').price).toBe('$16') // 13 + 4 - 1
  })

  it('6. four cup drinks, plus canned and jarred house drinks marked coming soon with no price', () => {
    const cups = cat('Cold cups').items
    expect(cups.filter((i) => !i.comingSoon).map((i) => i.name)).toEqual(['House Sweet Tea', 'House Lemonade', 'Blueberry Lemonade', 'Jamaica (hibiscus)'])
    for (const d of cups.filter((i) => !i.comingSoon)) expect(d.description).toMatch(/cup/i)
    const soon = cups.filter((i) => i.comingSoon)
    expect(soon).toHaveLength(1)
    expect(soon[0].name).toMatch(/canned or jarred/i)
    expect(soon[0].price).toBeUndefined()
    expect(visible()).toMatch(/Canned or jarred house drinks[^]*Coming soon/)
  })

  it('7. no smoker on the truck: nothing promises pit-smoked chicken, and the copy says fire-grilled', () => {
    const all = visible()
    expect(all).not.toMatch(/pit[- ]smoked|onboard smoker|smoked chicken|pit barbecue|pit bbq|smoked (?:thigh|chixn)/i)
    expect(all).toMatch(/fire-grilled/i)
  })

  it('8. every bowl offers cilantro-lime or Rojo rice and pinto or black beans; corn is only the street corn side', () => {
    const groups = cat('Chixn Bowls').choices!
    const rice = groups.find((g) => g.label === 'Rice')!
    const beans = groups.find((g) => g.label === 'Beans')!
    expect(rice.pick).toBe('one')
    expect(rice.options.map((o) => o.name)).toEqual(['Cilantro-lime rice', 'Rojo rice'])
    expect(beans.pick).toBe('one')
    expect(beans.options.map((o) => o.name)).toEqual(['Pinto beans', 'Black beans'])
    expect(groups.find((g) => g.label === 'Toppings')!.pick).toBe('any')
    expect(JSON.stringify(groups)).not.toMatch(/corn/i)
    expect(cat('Sides').items.map((i) => i.name)).toEqual(['Creole Street Corn'])
  })

  it('9. green chile mac is not on the board', () => {
    const everything = `${JSON.stringify(menu().props)} ${visible()} ${PHOTOS.map((p) => p.id).join(' ')}`
    expect(everything).not.toMatch(/\bmac\b|mac (?:and|&|n) cheese|macaroni/i)
    expect(existsSync(join(app, 'tenants', SLUG, 'photos', 'hatch-green-chile-mac.webp'))).toBe(false)
  })

  it('10. every menu item with a photo has its own photo, named by item id, in one folder', () => {
    const dir = join(app, 'tenants', SLUG, 'photos')
    for (const i of PHOTO_ITEMS) {
      expect(existsSync(join(dir, `${i.id}.webp`)), i.id).toBe(true)
      expect(PHOTOS.find((p) => p.id === i.id)?.file).toBe(`${i.id}.webp`)
    }
    // Every dish on the menu page shows the image registered for its item id.
    const doc = menu()
    for (const c of MENU) for (const i of c.items) {
      const shown = doc.props.categories.find((x) => x.name === c.name)!.items.find((x) => x.name === i.name)!
      if (i.noPhoto) expect(shown.image, i.id).toBeUndefined()
      else expect(shown.image?.assetId, i.id).toBe(tenantAssetId(SLUG, i.id))
    }
    expect(new Set(PHOTO_ITEMS.map((i) => i.id)).size).toBe(PHOTO_ITEMS.length)
  })

  it('11. every registered photo file exists, has alt text and is served from the site folder', () => {
    const dir = join(app, 'tenants', SLUG, 'photos')
    for (const p of PHOTOS) {
      expect(existsSync(join(dir, p.file)), p.id).toBe(true)
      expect(p.alt.length, p.id).toBeGreaterThan(8)
      expect(p.alt, p.id).not.toMatch(/\bbottle\b|\bcan\b|pit-smoked/i)
    }
    for (const p of built.photos) expect(built.files.has(`public/assets/${p.file}`), p.file).toBe(true)
  })
})

describe('Paradise Chixn: launch content rules', () => {
  it('12. ordering stays on "coming soon" until real links exist: no order links, no forms posting anywhere', () => {
    const all = html()
    expect(all).not.toMatch(/<form\b/i)
    // The only outside link is the small "Site by Yakini" credit in the footer.
    expect([...new Set([...all.matchAll(/href="(https?:\/\/[^"]+)"/gi)].map((m) => m[1]))]).toEqual(['https://yakini.digital'])
    expect(visible()).toMatch(/Order ahead is coming soon/)
    expect(built.doc.integrations).toMatchObject({ bookingEnabled: false, formsEnabled: false })
    for (const p of built.doc.pages) for (const s of p.sections) if (s.type === 'contact_form' || s.type === 'catering_request') expect(s.hidden, s.id).toBe(true)
  })

  it('13. no invented schedule, address, hours, phone or email', () => {
    const b = built.doc.business
    expect(b.phone ?? '').toBe('')
    expect(b.email ?? '').toBe('')
    expect(b.address ?? '').toBe('')
    expect(JSON.stringify(b.hours ?? [])).toBe('[]')
    const text = visible()
    expect(text).not.toMatch(/\b\d{2,5}\s+[A-Z][a-z]+\s+(St|Street|Ave|Avenue|Blvd|Rd|Road|Dr|Drive)\b/)
    expect(text).not.toMatch(/\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i)
    expect(text).not.toMatch(/\(\d{3}\)\s?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/)
    expect(html()).not.toMatch(/href="(?:tel|mailto):/i)
    const home = built.doc.pages.find((p) => p.id === 'home')!
    expect(home.sections.filter((s) => s.type === 'today' && !s.hidden)).toHaveLength(1)
    expect(visible()).toMatch(/schedule and spots are being set now/i)
  })

  it('14. customer-facing copy never names stack vendors or expands BRSA', () => {
    const banned = /\b(vercel|supabase|next\.js|nextjs|turbo(repo)?|github|appwrite|stripe|square|toast pos|clover|doordash|uber ?eats|grubhub|resend|cloudflare|godaddy|paypal|brsa|business registry)\b/i
    const doc = JSON.stringify({ ...built.doc, style: undefined })
    expect(visible()).not.toMatch(banned)
    expect(doc).not.toMatch(banned)
    expect(String(built.files.get('README.txt'))).not.toMatch(/BRSA/i)
  })

  it('15. pre-launch: every page and header say noindex, there is no canonical, robots.txt blocks everything', () => {
    const pages = JSON.parse(String(built.files.get('site/pages.json'))).pages as Record<string, string>
    for (const [slug, page] of Object.entries(pages)) {
      expect(page, slug).toMatch(/<meta name="robots" content="noindex/)
      expect(page, slug).not.toMatch(/rel="canonical"|property="og:url"/)
    }
    expect(String(built.files.get('public/robots.txt'))).toContain('Disallow: /')
    expect(String(built.files.get('next.config.mjs'))).toContain('noindex, nofollow')
  })

  it('16. every image path used by the pages exists in the site folder', () => {
    const paths = new Set([...html().matchAll(/(?:src|href)="(\/(?:assets|_site-assets)\/[^"?]+)/g)].map((m) => m[1]))
    expect(paths.size).toBeGreaterThan(10)
    for (const p of paths) expect(built.files.has(`public${p}`), p).toBe(true)
  })

  it('17. no Momma Sally’s leftovers or kit sample copy', () => {
    const all = `${visible()} ${JSON.stringify(built.doc)}`
    expect(all).not.toMatch(/momma|sally|mamasallys|brisket|west texas|thanksgiving/i)
    expect(visible()).not.toMatch(/\[\[|\]\]/)
    expect(lintCopy(visible())).toEqual([])
  })

  it('uses the Signature look on a dark surface', () => {
    expect(built.doc.style).toMatchObject({ preset: 'signature', surface: 'dark' })
  })

  it('never uses the kit’s sample photos and has no placeholder text left in the live pages', () => {
    const sample = JSON.stringify(BUILDER_KITS['food-truck']!.template({ name: 'x' })).match(/"assetId":"[^"]+"/g) ?? []
    const mine = new Set(PHOTOS.map((p) => tenantAssetId(SLUG, p.id)))
    for (const a of JSON.stringify(built.doc).match(/"assetId":"([^"]+)"/g) ?? []) expect(mine.has(a.slice(11, -1)) || sample.length === 0, a).toBe(true)
    expect(html()).not.toMatch(/example\.com|lorem ipsum/i)
  })
})

describe('Paradise Chixn: the committed website folder is current', () => {
  it('matches what the tenant builds today (run `npm run tenant:build -w builder -- paradise-chixn` if this fails)', () => {
    const walk = (d: string, base = d): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        if (e.name === 'node_modules' || e.name === '.next' || e.name === 'package-lock.json') return []
        const p = join(d, e.name)
        return e.isDirectory() ? walk(p, base) : [p.slice(base.length + 1)]
      })
    const onDisk = walk(out).sort()
    expect(onDisk).toEqual([...built.files.keys()].sort())
    for (const [name, data] of built.files) {
      const want = typeof data === 'string' ? Buffer.from(data) : data
      expect(readFileSync(join(out, name)).equals(want), name).toBe(true)
    }
  })
})
