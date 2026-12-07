import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ORDER_CHANNELS, ORDER_PLACEHOLDER, PRIMARY_ORDER_URL, TRUCK_SCHEDULE, PHONE_DISPLAY, PUBLIC_EMAIL, ALLOW_INDEXING } from './site.ts'

const root = fileURLToPath(new URL('..', import.meta.url))

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return walk(p)
    return /\.(tsx?|svg)$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : []
  })
}

const sources = ['app', 'components', 'config'].flatMap(d => walk(join(root, d))).filter(p => !p.endsWith('.svg'))
const allCopy = sources.map(p => readFileSync(p, 'utf8')).join('\n')

test('ordering stays on placeholders until real links are configured', () => {
  if (process.env.NEXT_PUBLIC_ORDER_PICKUP_URL || process.env.NEXT_PUBLIC_ORDER_GOOGLE_URL || process.env.NEXT_PUBLIC_ORDER_DELIVERY_URL) return
  assert.equal(PRIMARY_ORDER_URL, ORDER_PLACEHOLDER)
  for (const c of ORDER_CHANNELS) {
    assert.equal(c.live, false)
    assert.equal(c.url, ORDER_PLACEHOLDER)
  }
})

test('no invented schedule, address, hours, phone or email', () => {
  assert.deepEqual(TRUCK_SCHEDULE, [])
  assert.equal(PHONE_DISPLAY, '')
  assert.equal(PUBLIC_EMAIL, '')
  // No street addresses or clock times anywhere in the site source.
  assert.doesNotMatch(allCopy, /\b\d{2,5}\s+[A-Z][a-z]+\s+(St|Street|Ave|Avenue|Blvd|Rd|Road|Dr|Drive)\b/)
  assert.doesNotMatch(allCopy, /\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i)
  assert.doesNotMatch(allCopy, /\(\d{3}\)\s?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/)
})

test('customer-facing source never names stack vendors or expands BRSA', () => {
  const banned = /\b(vercel|supabase|next\.js|nextjs|turbo(repo)?|github|appwrite|stripe|square|toast pos|clover|doordash|uber ?eats|grubhub|resend|cloudflare|godaddy)\b/i
  for (const p of sources) {
    const text = readFileSync(p, 'utf8')
      // ignore import specifiers and type imports — not visible to customers
      .replace(/^import .*$/gm, '')
    assert.doesNotMatch(text, banned, p)
  }
  assert.doesNotMatch(allCopy, /BRSA/i)
})

test('pre-launch builds ask search engines not to index', () => {
  if (process.env.NEXT_PUBLIC_SITE_URL) return
  assert.equal(ALLOW_INDEXING, false)
})

test('every image path used in source exists in public/', () => {
  const paths = new Set([...allCopy.matchAll(/['"`(](\/(?:menu-photos|photos|brand)\/[\w./-]+\.(?:webp|svg|jpg|png))/g)].map(m => m[1]))
  paths.add('/og.jpg')
  // logo files + og image; dish photos are covered by the photo-registry tests
  assert.ok(paths.size >= 2)
  // Dish photos must come from the registry, never hard-coded paths.
  assert.doesNotMatch(allCopy.replace(/^.*config\/photos.*$/gm, ''), /['"`]\/(?:menu-)?photos\/[\w-]+\.webp/)
  for (const p of paths) assert.ok(existsSync(join(root, 'public', p)), p)
})

test('no Momma Sally’s leftovers', () => {
  assert.doesNotMatch(allCopy, /momma|sally|mamasallys|brisket|west texas|thanksgiving/i)
})
