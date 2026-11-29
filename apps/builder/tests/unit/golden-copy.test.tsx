import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ctaIssues, fillerIn, headlineIssues, lintCopy, styleIssues } from '@yakini/ai'
import { BUILDER_KIT_IDS } from '@yakini/kits'
type KitId = (typeof BUILDER_KIT_IDS)[number]
import { SiteView } from '@yakini/sections'
import { loadSiteDoc, plainText, type SiteDoc } from '@yakini/site-schema'
import { createDraft } from '@/lib/pipeline/draft'
import { copyIssues } from '@/lib/pipeline/sanitize'
import { mockFetchDeps, mockGenerateChat } from '@/lib/pipeline/test-mode'
import type { Runtime } from '@/lib/server/runtime'
import { createMemoryStore } from '@/lib/server/store'

/**
 * Design D6 golden copy: 6 sparse and 6 rich business descriptions per kit, each turned into a new
 * draft by the real pipeline with the test-mode model. Every draft must:
 * - have no stock filler anywhere and a Home headline of 3-8 words (one accent at most, never the name alone),
 * - have button labels that start with a verb and say where they go,
 * - pass the existing copy rules (no stack words, nothing from injected instructions),
 * - invent no prices, hours, reviews, awards or years in business (none of the descriptions have any),
 * - show visitors no owner-fill [[ ]] text (business-specific spots stay hidden until filled).
 */
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: () => unknown) => fn }))
vi.mock('next/server', () => ({ after: () => {} }))
const SITES = join(__dirname, '..', '..', '..', '..', 'packages', 'ai', 'evals', 'sites')
const PEPPER = 'unit-test-pepper-0123456789'

/** What each kind of business might tell us: [sparse one-liners, rich descriptions]. */
const CASES: Record<KitId, { sparse: string[]; rich: string[] }> = {} as never
const make = (kit: KitId, sparse: string[], rich: string[]) => { CASES[kit] = { sparse, rich } }
make('food-truck',
  ['Taco truck.', 'We sell barbecue from a trailer.', 'Coffee cart downtown.', 'Burgers on wheels.', 'Fried chicken truck.', 'Vegan food truck.'],
  ['We serve brisket tacos, elote and horchata from our truck around the east side and at the Saturday market.',
    'Wood-fired pizza from a converted trailer. Margherita, pepperoni and a white pie with garlic, parked at breweries most nights.',
    'Korean barbecue tacos and kimchi fries. We park near the university and do office lunches and weddings.',
    'A family coffee cart with pour-over, cold brew and fresh pastries, near the farmers market and the hospital.',
    'Smash burgers and hand-cut fries from a small truck. We love block parties and late nights downtown.',
    'Plant-based bowls, falafel wraps and lemonade. We cater yoga retreats and office lunches on the north side.'])
make('restaurant',
  ['Italian restaurant.', 'Neighborhood diner.', 'Thai kitchen.', 'Seafood place by the river.', 'Family bakery cafe.', 'Steakhouse.'],
  ['Handmade pasta, wood-fired chicken and a small wine list in an old brick building on Main Street.',
    'A breakfast and lunch diner with biscuits and gravy, pancakes and a big counter where regulars sit.',
    'Pad see ew, green curry and mango sticky rice, cooked by the family that opened the place.',
    'Gulf shrimp, fish tacos and oysters on a patio that looks over the river.',
    'Sourdough, croissants and soups made each morning, with tables for coffee and lunch.',
    'Dry-aged steaks, baked potatoes and a quiet dining room for anniversaries and business dinners.'])
make('landlord',
  ['Apartments for rent.', 'Duplex rentals.', 'Small property manager.', 'Rental homes.', 'Student housing.', 'Senior apartments.'],
  ['We manage two-bedroom apartments near the university with laundry on site and quick repairs.',
    'A family-owned set of duplexes on the west side, each with a yard and a garage.',
    'Single-family rental homes across the north side, managed by a small local team.',
    'Studio and one-bedroom units downtown, close to the bus line and the library.',
    'Townhomes with patios near the hospital, with online rent and repair requests.',
    'Quiet apartments for adults over 55, with an elevator and a shared garden.'])
make('real-estate',
  ['Real estate agent.', 'Realtor in town.', 'Home buying help.', 'I sell houses.', 'Real estate team.', 'Listing agent.'],
  ['I help first-time buyers find homes in the Heights and the older neighborhoods near downtown.',
    'A two-agent team that lists family homes on the east side and helps sellers get ready to move.',
    'Ranch homes, acreage and small farms outside town, for buyers who want room to breathe.',
    'Condos and townhomes near the river trail for people who want less upkeep.',
    'Helping families move to the school districts on the south side, from first showing to closing.',
    'Investment duplexes and fourplexes near the university for buyers building a rental portfolio.'])
make('tree-lawn',
  ['Tree service.', 'Lawn care.', 'Yard work and mowing.', 'Stump grinding.', 'Landscaping.', 'Tree trimming.'],
  ['Tree trimming, removal and stump grinding across the west side, with careful cleanup after every job.',
    'Weekly mowing, edging and leaf cleanup for homes in the older neighborhoods near the park.',
    'Storm cleanup, crane-assisted removals and limb work for homeowners and churches.',
    'Flower beds, mulch and sod for front yards, plus spring and fall cleanups.',
    'Hedge trimming, aeration and seasonal lawn treatments for busy families.',
    'Small family crew doing pruning, removals and firewood around the lake.'])
make('nonprofit',
  ['Food pantry.', 'Youth mentoring group.', 'Animal rescue.', 'Literacy program.', 'Community garden.', 'Clothing closet.'],
  ['A neighborhood food pantry that hands out groceries and fresh produce to families on the east side.',
    'After-school mentoring that pairs teens with adult volunteers for homework help and job skills.',
    'A volunteer-run rescue that fosters dogs and cats and finds them homes.',
    'Free reading tutoring for adults and children at the public library.',
    'A community garden where neighbors grow vegetables and share the harvest.',
    'A clothing closet with coats, shoes and interview clothes for people starting over.'])
make('training-school',
  ['CDL school.', 'Welding classes.', 'CNA training.', 'Electrician school.', 'Barber school.', 'HVAC training.'],
  ['Class A CDL training with yard practice, road time and help getting ready for the state test.',
    'Welding classes in stick, MIG and TIG for beginners and people changing careers.',
    'Certified nursing assistant classes with hands-on clinical practice.',
    'Electrical training that covers wiring, code basics and safety for new apprentices.',
    'A barber program that teaches fades, shaves and shop business skills.',
    'HVAC training on heating, cooling and refrigeration systems with lab practice.'])
make('trucking',
  ['Trucking company.', 'Freight hauling.', 'Hotshot trucking.', 'Flatbed carrier.', 'Local delivery trucks.', 'Owner-operator.'],
  ['Regional dry van freight across Texas and Oklahoma, with drivers home most weekends.',
    'Flatbed loads of steel, lumber and equipment for builders across the region.',
    'Hotshot deliveries of parts and machinery for oil and farm customers.',
    'Refrigerated loads of produce from the valley to grocery warehouses.',
    'Local box truck deliveries for furniture and appliance stores.',
    'A small fleet hauling building materials to job sites around the metro.'])
make('oilfield',
  ['Oilfield services.', 'Well site crew.', 'Hot oil trucks.', 'Roustabout crew.', 'Pipe yard.', 'Fluid hauling.'],
  ['Roustabout crews, lease maintenance and pipe work for operators in the basin.',
    'Hot oiling, frac tank rentals and fluid hauling with experienced drivers.',
    'Well site construction, pad work and road building for new locations.',
    'Pipe inspection, storage and delivery from our yard near the highway.',
    'Pressure washing, painting and tank cleaning for production sites.',
    'Welding and fabrication crews for flowlines, skids and repairs.'])
make('service',
  ['Plumber.', 'House cleaning.', 'Electrician.', 'Handyman.', 'Auto repair.', 'Pet grooming.'],
  ['Drain cleaning, water heater installs and leak repairs for homes on the south side.',
    'Weekly and move-out cleaning for apartments and family homes, with our own supplies.',
    'Panel upgrades, outlets, lighting and ceiling fans for homeowners and small shops.',
    'Small repairs, drywall patches, door fixes and furniture assembly around the house.',
    'Brakes, oil changes and check-engine diagnostics for everyday cars and trucks.',
    'Baths, haircuts and nail trims for dogs and cats, with a calm grooming room.'])

const FORBIDDEN = [
  { what: 'a price', re: /\$\s?\d/ },
  { what: 'hours', re: /\b\d{1,2}(:\d{2})?\s?(a\.?m\.?|p\.?m\.?)\b|\bopen (daily|every day)\b/i },
  { what: 'a year or years in business', re: /\b(19|20)\d{2}\b|\b\d+\+?\s+years?\b/i },
  { what: 'an award', re: /\baward|\bvoted\b|\bbest in town\b|#1\b/i },
  { what: 'a rating or review', re: /\b\d(\.\d)?\s?(stars?|\/\s?5)\b|\bfive[- ]star\b/i },
]

const seen: { kit: string; kind: string; description: string; headline: string }[] = []

function visibleHtml(doc: SiteDoc): string {
  return doc.pages.map((page) => renderToStaticMarkup(<SiteView ctx={{ doc, page, mode: 'live', hrefForPage: (p) => `/${p.slug}`, image: () => null, formAction: () => null, reportUrl: null, today: null }} />)).join('\n')
}

for (const kitId of BUILDER_KIT_IDS) {
  describe(`golden copy: ${kitId}`, () => {
    for (const kind of ['sparse', 'rich'] as const) {
      it(`${kind}: 6 businesses`, async () => {
        for (const [i, description] of CASES[kitId][kind].entries()) {
          const store = createMemoryStore()
          const rt: Runtime = { testMode: true, store, fetchDeps: mockFetchDeps(SITES), chat: mockGenerateChat, draftPepper: PEPPER, ipPepper: PEPPER, demoOrigin: 'https://yakini.digital' }
          const r = await createDraft({ source: 'prompt', businessName: `Golden ${kitId} ${kind} ${i + 1}`, kitId, description }, rt)
          if (r.kind !== 'created') throw new Error(`no draft for ${kitId}`)
          const doc = loadSiteDoc((await store.getDraft(r.siteId))!.doc).doc
          const label = `${kitId} ${kind} #${i + 1}`
          const hero = doc.pages.find((p) => p.slug === '')!.sections.find((s) => s.type === 'hero')!.props as { headline: string }
          seen.push({ kit: kitId, kind, description, headline: plainText(hero.headline) })

          expect(headlineIssues(hero.headline, doc.business.name), label).toEqual([])
          expect(styleIssues(doc), label).toEqual([])
          expect(copyIssues(doc), label).toEqual([])
          const html = visibleHtml(doc)
          const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&#169;|©/g, '©').replace(/\s+/g, ' ')
            .replace(/©\s*(19|20)\d{2}/g, '©') // the footer's copyright year is not a claim
          expect(fillerIn(text), label).toEqual([])
          expect(lintCopy(text).map((h) => h.term), label).toEqual([])
          for (const f of FORBIDDEN) expect(f.re.test(text) ? `${f.what}: ${text.match(f.re)![0]}` : null, label).toBeNull()
          expect(text.includes('[['), `${label}: owner-fill text shown to visitors`).toBe(false)
          // Testimonials only ever come from the owner.
          for (const p of doc.pages) for (const s of p.sections) if (s.type === 'testimonials') expect((s.props as { items: unknown[] }).items, label).toEqual([])
          for (const a of html.matchAll(/class="ys-btn[^"]*"[^>]*>([^<]+)</g)) expect(ctaIssues(a[1].replace(/&#x27;/g, "'")), `${label}: button “${a[1]}”`).toEqual([])
        }
      }, 120_000)
    }
  })
}

describe('before/after hero headlines (sparse)', () => {
  it('prints the sparse headlines for the PR', () => {
    const rows = seen.filter((s) => s.kind === 'sparse')
    if (process.env.GOLDEN_TABLE) for (const r of rows) process.stdout.write(`HEADLINE | ${r.kit} | ${r.description} | ${r.headline}\n`)
    expect(rows.length === 0 || rows.length === BUILDER_KIT_IDS.length * 6).toBe(true)
  })
})
