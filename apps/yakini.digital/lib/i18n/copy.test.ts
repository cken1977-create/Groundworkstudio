import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pickerCopy, pricingNotes, pricingPageCopy } from './pricing-copy'
import { shellCopy } from './shell'

const BANNED = [/Supabase/i, /Vercel/i, /Twilio/i, /Stripe/i, /GoHighLevel/i, /ElevenLabs/i, /HeyGen/i, /Sentry/i, /\bCartel\b/, /AI-built/i, /AI built/i, /built by AI/i]

function stringsFrom(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value)
  else if (typeof value === 'function') {
    try { const out = value('x', 'y', 'z', 3, '5') as unknown; if (typeof out === 'string') into.push(out) } catch { /* arity */ }
  } else if (Array.isArray(value)) value.forEach((v) => stringsFrom(v, into))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => stringsFrom(v, into))
  return into
}

describe('customer-facing Spanish copy', () => {
  it('does not name stack companies, say AI-built, or mention Cartel', () => {
    const corpus = [
      ...stringsFrom(shellCopy('es')),
      ...stringsFrom(pricingNotes('es')),
      ...stringsFrom(pricingPageCopy('es')),
      ...stringsFrom(pickerCopy('es')),
      readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'pricing-copy.ts'), 'utf8'),
    ]
    for (const text of corpus) {
      for (const re of BANNED) {
        assert.equal(re.test(text), false, `Banned pattern ${re} in: ${text.slice(0, 160)}`)
      }
    }
  })

  it('does not show a pending native-review disclaimer', () => {
    const corpus = [...stringsFrom(shellCopy('es')), ...stringsFrom(shellCopy('en'))].join('\n')
    assert.doesNotMatch(corpus, /revisión nativa/i)
    assert.doesNotMatch(corpus, /pending a native review/i)
  })
})
