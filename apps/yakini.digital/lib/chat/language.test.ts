import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fallbackAnswer } from './knowledge'
import {
  LINKS_EN,
  LINKS_ES,
  coerceReply,
  messageLooksSpanish,
  resolveChatLocale,
  spokenLocale,
} from './language'

describe('resolveChatLocale', () => {
  it('treats a Spanish question as Spanish when the body has no language field', () => {
    assert.equal(messageLooksSpanish('¿Cuánto cuesta Yakini?'), true)
    assert.equal(resolveChatLocale({ message: '¿Cuánto cuesta Yakini?' }), 'es')
    assert.equal(resolveChatLocale({ message: 'cuanto cuesta yakini' }), 'es')
  })

  it('treats a Spanish page as Spanish even when the question is English', () => {
    assert.equal(resolveChatLocale({ message: 'How much does it cost?', page: '/es' }), 'es')
    assert.equal(resolveChatLocale({ message: 'How much does it cost?', page: '/es/pricing' }), 'es')
    assert.equal(
      resolveChatLocale({
        message: 'How much does it cost?',
        referer: 'https://yakini.digital/es/pricing',
      }),
      'es',
    )
    assert.equal(resolveChatLocale({ message: 'How much does it cost?', locale: 'es' }), 'es')
  })

  it('keeps an English question on an English page in English', () => {
    assert.equal(messageLooksSpanish('How much does it cost?'), false)
    assert.equal(
      resolveChatLocale({
        message: 'How much does it cost?',
        page: '/pricing',
        referer: 'https://yakini.digital/pricing',
      }),
      'en',
    )
  })

  it('lets a Spanish question on an English page win', () => {
    assert.equal(
      resolveChatLocale({ message: '¿Cuánto cuesta Yakini?', page: '/pricing', locale: 'en' }),
      'es',
    )
  })
})

describe('coerceReply', () => {
  it('replaces an English model draft when the turn is Spanish', () => {
    const fb = fallbackAnswer('¿Cuánto cuesta Yakini?')
    const out = coerceReply('Of course — Yakini setup starts at $299.', fb.text, 'es')
    assert.equal(out, fb.text)
    assert.match(out, /Implementación desde \$299/)
    assert.doesNotMatch(out, /Of course/)
  })

  it('keeps a Spanish model reply', () => {
    const model = 'Claro — la implementación empieza en $299. La cotización por escrito es la que vale.'
    assert.equal(coerceReply(model, 'no uses este texto', 'es'), model)
  })

  it('keeps an English model reply on an English turn', () => {
    const model = 'Of course — Yakini setup starts at $299.'
    assert.equal(coerceReply(model, 'fallback', 'en'), model)
  })
})

describe('chat link targets', () => {
  it('sends Spanish Ve tu kit to the Spanish home and English See your kit to /demo', () => {
    assert.equal(LINKS_ES.demo.href, '/es')
    assert.equal(LINKS_ES.demo.label, 'Ve tu kit')
    assert.notEqual(LINKS_ES.demo.href, '/demo')
    assert.notEqual(LINKS_ES.demo.href, '/es/demo')
    assert.equal(LINKS_EN.demo.href, '/demo')
    assert.equal(LINKS_EN.demo.label, 'See your kit')
  })
})

describe('spokenLocale', () => {
  it('speaks Spanish when the answer is Spanish', () => {
    assert.equal(spokenLocale('Implementación desde $299. La cotización por escrito es la que vale.'), 'es')
    assert.equal(spokenLocale('Of course — setup starts at $299.', 'en'), 'en')
    assert.equal(spokenLocale('Setup from $299.', 'es'), 'es')
  })
})
