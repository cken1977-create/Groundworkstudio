import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { BOWL_STYLES, COMBOS, DRINKS, EXTRAS, SAUCES, SIZES, TOSS } from './menu.ts'
import { MENU_PHOTO_DIR, PHOTO_ALT, PHOTO_IDS, photo } from './photos.ts'

const publicDir = fileURLToPath(new URL('../public', import.meta.url))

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

test('every menu item has its own photo, named by item id, in one folder', () => {
  const items = [...SIZES, TOSS, ...EXTRAS, ...DRINKS, ...COMBOS]
  const ids = [...BOWL_STYLES.map(s => s.id), ...items.map(i => i.id)]
  for (const id of ids) {
    const p = photo(id)
    assert.equal(p.src, `${MENU_PHOTO_DIR}/${id}.webp`)
    assert.ok(existsSync(`${publicDir}${p.src}`), p.src)
  }
  for (const s of BOWL_STYLES) assert.equal(s.photo.src, `${MENU_PHOTO_DIR}/${s.id}.webp`)
  // Every non-sized item gets a distinct file (sizes share the bowl photo).
  const unique = items.filter(i => !SIZES.includes(i)).map(i => i.id)
  assert.equal(new Set(unique).size, unique.length)
})

test('every registered photo file exists and has alt text that stays on the launch board', () => {
  for (const id of PHOTO_IDS) {
    assert.ok(existsSync(`${publicDir}${MENU_PHOTO_DIR}/${id}.webp`), id)
    assert.ok(PHOTO_ALT[id].length > 10, id)
    assert.doesNotMatch(PHOTO_ALT[id], /corn|smoked|bottle|can\b/i, id)
  }
})
