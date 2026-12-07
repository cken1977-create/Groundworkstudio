import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BOWL_BASE,
  BOWL_STYLES,
  COMBOS,
  COMING_SOON_DRINKS,
  DRINKS,
  EXTRAS,
  FAMILY_PACK,
  SIDES,
  SIGNATURE_SAUCES,
  SIZES,
  TOSS,
  WEEKEND_ITEMS,
  WEEKEND_PRICES,
  WEEKEND_STYLES,
  YOGURT_SAUCES,
} from './menu.ts'
import { MENU_PHOTO_DIR, PHOTO_ALT, PHOTO_IDS, photo } from './photos.ts'

const publicDir = fileURLToPath(new URL('../public', import.meta.url))

const price = (items: { name: string; price: number }[], name: string) => items.find(i => i.name === name)?.price

test('all six locked styles are on the menu, each with a sauce and a yogurt pairing', () => {
  assert.deepEqual(BOWL_STYLES.map(s => s.name), [
    'Mojo',
    'Green Chile Lemon Pepper',
    'BBQ',
    'Jerk',
    'Southern Creole',
    'Chicken & Andouille Jambalaya',
  ])
  assert.equal(BOWL_STYLES.length, 6)
  for (const style of BOWL_STYLES) assert.ok(style.yogurt.length > 4, style.id)
  assert.equal(BOWL_STYLES.find(style => style.id === 'bbq')?.sauce, 'Blueberry BBQ')
})

test('sauce board is 4 signature sauces plus 3 yogurt sauces that do not overlap', () => {
  assert.deepEqual([...SIGNATURE_SAUCES], [
    'Texas Tea',
    'Green Chile Lemon Pepper',
    'Blueberry BBQ',
    'Jerk Honey Butter',
  ])
  assert.deepEqual(YOGURT_SAUCES.map(y => y.name), [
    'Smoked Pecan Yogurt',
    'Toasted Pepita Green Chile',
    'Benne Seed Creole',
  ])
  assert.equal(new Set([...SIGNATURE_SAUCES, ...YOGURT_SAUCES.map(y => y.name)]).size, 7)
})

test('launch prices match the owner menu card', () => {
  assert.equal(price(SIZES, 'Regular'), 10)
  assert.equal(price(SIZES, 'Big'), 13)
  assert.match(SIZES[0].detail ?? '', /5 oz/)
  assert.match(SIZES[1].detail ?? '', /6 oz/)
  assert.equal(TOSS.price, 10)
  assert.equal(price(EXTRAS, 'Extra signature sauce'), 1)
  assert.equal(price(EXTRAS, 'Extra yogurt sauce'), 2)
  assert.equal(price(EXTRAS, 'Extra chixn'), 3)
  assert.equal(price(SIDES, 'Creole Street Corn'), 6)
  for (const d of DRINKS) assert.equal(d.price, 4, d.name)
  assert.equal(price(COMBOS, 'Regular combo'), 13)
  assert.equal(price(COMBOS, 'Big combo'), 16)
  assert.equal(FAMILY_PACK.price, 40)
})

test('weekends: Creole and jambalaya stay on the menu and are marked as weekend specials', () => {
  assert.deepEqual(WEEKEND_STYLES.map(s => s.name), ['Southern Creole', 'Chicken & Andouille Jambalaya'])
  assert.deepEqual(WEEKEND_PRICES['southern-creole'], { regular: 10, big: 13 })
  assert.deepEqual(WEEKEND_PRICES.jambalaya, { regular: 13, big: 16 })
  assert.equal(WEEKEND_ITEMS.length, 2)
  assert.ok(BOWL_STYLES.some(s => s.id === 'southern-creole' && s.weekend))
  assert.ok(BOWL_STYLES.some(s => s.id === 'jambalaya' && s.weekend))
})

test('combos save $1 against a bowl plus a drink', () => {
  assert.equal(price(COMBOS, 'Regular combo'), price(SIZES, 'Regular')! + DRINKS[0].price - 1)
  assert.equal(price(COMBOS, 'Big combo'), price(SIZES, 'Big')! + DRINKS[0].price - 1)
})

test('four cup drinks, plus canned and jarred house drinks marked coming soon', () => {
  assert.deepEqual(DRINKS.map(d => d.name), ['House Sweet Tea', 'House Lemonade', 'Blueberry Lemonade', 'Jamaica (hibiscus)'])
  for (const d of DRINKS) {
    assert.equal(d.price, 4, d.name)
    assert.match(d.detail ?? '', /cup/i)
    assert.doesNotMatch(`${d.name} ${d.detail}`, /bottle|can\b|sealed/i)
  }
  assert.equal(COMING_SOON_DRINKS.length, 1)
  assert.match(COMING_SOON_DRINKS[0].name, /canned or jarred/i)
  assert.match(COMING_SOON_DRINKS[0].detail, /coming soon/i)
})

test('no smoker on the truck — style copy never promises pit-smoked chicken', () => {
  const copy = [...BOWL_STYLES, ...WEEKEND_STYLES].map(s => `${s.name} ${s.blurb} ${s.sauce}`).join(' ')
  assert.doesNotMatch(copy, /pit-smoked|onboard smoker|smoked chicken|pit barbecue|pit bbq/i)
})

test('every bowl offers cilantro-lime or Rojo rice and pinto or black beans; corn is the street corn side', () => {
  assert.match(BOWL_BASE, /cilantro-lime or Rojo rice/i)
  assert.match(BOWL_BASE, /pinto or black beans/i)
  assert.doesNotMatch(BOWL_BASE, /corn/i)
  assert.equal(SIDES.length, 1)
  assert.equal(SIDES[0].name, 'Creole Street Corn')
  assert.equal(SIDES[0].price, 6)
})

test('green chile mac is not on the launch board', () => {
  const names = [...SIDES, ...SIZES, TOSS, ...EXTRAS, ...DRINKS, ...COMBOS, FAMILY_PACK, ...WEEKEND_ITEMS].map(i => i.name).join(' ')
  assert.doesNotMatch(names, /mac/i)
  assert.ok(!('hatch-green-chile-mac' in PHOTO_ALT))
})

test('every menu item has its own photo, named by item id, in one folder', () => {
  const items = [
    ...SIZES,
    TOSS,
    ...EXTRAS,
    ...SIDES,
    ...DRINKS,
    ...COMBOS,
    FAMILY_PACK,
    ...WEEKEND_ITEMS,
    ...YOGURT_SAUCES.map(y => ({ id: y.id, name: y.name, price: 0 })),
  ]
  const ids = [...BOWL_STYLES.map(s => s.id), ...WEEKEND_STYLES.map(s => s.id), ...items.map(i => i.id)]
  for (const id of ids) {
    const p = photo(id)
    assert.equal(p.src, `${MENU_PHOTO_DIR}/${id}.webp`)
    assert.ok(existsSync(`${publicDir}${p.src}`), p.src)
  }
  for (const s of [...BOWL_STYLES, ...WEEKEND_STYLES]) assert.equal(s.photo.src, `${MENU_PHOTO_DIR}/${s.id}.webp`)
})

test('every registered photo file exists and has alt text', () => {
  for (const id of PHOTO_IDS) {
    assert.ok(existsSync(`${publicDir}${MENU_PHOTO_DIR}/${id}.webp`), id)
    assert.ok(PHOTO_ALT[id].length > 10, id)
    assert.doesNotMatch(PHOTO_ALT[id], /\bbottle\b|\bcan\b|pit-smoked/i, id)
  }
})
