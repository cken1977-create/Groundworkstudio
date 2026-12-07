import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOWL_STYLES, COMBOS, DRINKS, EXTRAS, MENU_PHOTOS, SAUCES, SIZES, TOSS } from './menu.ts'

const price = (items: { name: string; price: number }[], name: string) => items.find(i => i.name === name)?.price

test('launch board: four styles, each with its own house sauce', () => {
  assert.deepEqual(BOWL_STYLES.map(s => s.name), ['Green Chile Lemon Pepper', 'Jerk', 'BBQ', 'Southern Creole'])
  assert.deepEqual(SAUCES, ['Green Chile Lemon Pepper', 'Jerk Honey Butter', 'Blueberry BBQ', 'Texas Tea'])
  assert.equal(new Set(SAUCES).size, 4)
})

test('launch prices match the owner menu card', () => {
  assert.equal(price(SIZES, 'Regular'), 10)
  assert.equal(price(SIZES, 'Big'), 13)
  assert.equal(TOSS.price, 10)
  assert.equal(price(EXTRAS, 'Extra sauce'), 1)
  assert.equal(price(EXTRAS, 'Extra chixn'), 3)
  for (const d of DRINKS) assert.equal(d.price, 4, d.name)
  assert.equal(price(COMBOS, 'Regular combo'), 13)
  assert.equal(price(COMBOS, 'Big combo'), 16)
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

test('no smoker on the truck — copy never promises smoked food', () => {
  const copy = BOWL_STYLES.map(s => `${s.name} ${s.blurb}`).join(' ')
  assert.doesNotMatch(copy, /smoked|smoker|pit/i)
})

test('every style photo has descriptive alt text', () => {
  for (const s of BOWL_STYLES) {
    assert.match(s.photo, /^\/photos\/.+\.webp$/)
    assert.ok(s.photoAlt.length > 20, s.id)
  }
})

test('bowls, toss, sauces, drinks and combos each have a launch photo with alt text', () => {
  for (const key of ['bowl', 'toss', 'sauces', 'drinks', 'combo'] as const) {
    const p = MENU_PHOTOS[key]
    assert.match(p.src, /^\/photos\/.+\.webp$/, key)
    assert.ok(p.alt.length > 20, key)
    assert.ok(p.w > 0 && p.h > 0, key)
  }
  // Alt text must not describe items that are off the launch board.
  for (const p of Object.values(MENU_PHOTOS)) assert.doesNotMatch(p.alt, /corn|smoked|bottle|can\b/i)
})
