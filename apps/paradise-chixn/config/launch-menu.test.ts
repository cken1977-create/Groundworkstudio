import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BOWL_BASE,
  BOWL_STYLES,
  COMBOS,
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

test('daily board: four styles, each with a signature sauce and a yogurt pairing', () => {
  assert.deepEqual(BOWL_STYLES.map(s => s.name), ['Mojo', 'Green Chile Lemon Pepper', 'BBQ', 'Jerk'])
  assert.deepEqual(BOWL_STYLES.map(s => s.sauce), ['Citrus-garlic mojo', 'Green Chile Lemon Pepper', 'Texas Tea', 'Jerk Honey Butter'])
  for (const s of BOWL_STYLES) assert.ok(s.yogurt.length > 4, s.id)
})

test('sauce board is cooked signatures plus 3 yogurt sauces that do not overlap', () => {
  assert.deepEqual([...SIGNATURE_SAUCES], [
    'Citrus-garlic mojo',
    'Green Chile Lemon Pepper',
    'Texas Tea',
    'Blueberry BBQ',
    'Jerk Honey Butter',
  ])
  assert.deepEqual(YOGURT_SAUCES.map(y => y.name), [
    'Smoked Pecan Yogurt',
    'Toasted Pepita Green Chile',
    'Benne Seed Creole',
  ])
  assert.equal(new Set([...SIGNATURE_SAUCES, ...YOGURT_SAUCES.map(y => y.name)]).size, 8)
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

test('weekends: Southern Creole and jambalaya, not on the daily board', () => {
  assert.deepEqual(WEEKEND_STYLES.map(s => s.name), ['Southern Creole', 'Chicken and andouille jambalaya'])
  assert.deepEqual(WEEKEND_PRICES['southern-creole'], { regular: 10, big: 13 })
  assert.deepEqual(WEEKEND_PRICES.jambalaya, { regular: 13, big: 16 })
  assert.equal(WEEKEND_ITEMS.length, 2)
  assert.ok(!BOWL_STYLES.some(s => s.id === 'southern-creole' || s.id === 'jambalaya'))
})

test('combos save $1 against a bowl plus a drink', () => {
  assert.equal(price(COMBOS, 'Regular combo'), price(SIZES, 'Regular')! + DRINKS[0].price - 1)
  assert.equal(price(COMBOS, 'Big combo'), price(SIZES, 'Big')! + DRINKS[0].price - 1)
})

test('cup drinks only — no sealed or bottled drinks before the processing permit', () => {
  assert.equal(DRINKS.length, 3)
  for (const d of DRINKS) {
    assert.match(d.detail ?? '', /cup/i)
    assert.doesNotMatch(`${d.name} ${d.detail}`, /bottle|can\b|sealed/i)
  }
})

test('no smoker on the truck — style copy never promises pit-smoked chicken', () => {
  const copy = [...BOWL_STYLES, ...WEEKEND_STYLES].map(s => `${s.name} ${s.blurb} ${s.sauce}`).join(' ')
  assert.doesNotMatch(copy, /pit-smoked|onboard smoker|smoked chicken|pit barbecue|pit bbq/i)
})

test('corn belongs on the street corn side, not in the daily bowl build', () => {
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
