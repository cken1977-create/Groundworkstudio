import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  alternatesFor,
  browserSuggestsSpanish,
  localeFromPath,
  localizeAbsolute,
  localizePath,
  readLocaleCookie,
  stripLocale,
} from './locale'

describe('stripLocale', () => {
  it('leaves English paths alone', () => {
    assert.equal(stripLocale('/pricing'), '/pricing')
    assert.equal(stripLocale('/'), '/')
  })
  it('strips the /es prefix', () => {
    assert.equal(stripLocale('/es'), '/')
    assert.equal(stripLocale('/es/'), '/')
    assert.equal(stripLocale('/es/pricing'), '/pricing')
    assert.equal(stripLocale('/es/watch/y1'), '/watch/y1')
  })
})

describe('localeFromPath', () => {
  it('reads the /es prefix', () => {
    assert.equal(localeFromPath('/es'), 'es')
    assert.equal(localeFromPath('/es/pricing#build'), 'es')
    assert.equal(localeFromPath('/pricing'), 'en')
  })
  it('treats /clase as Spanish and /class as English', () => {
    assert.equal(localeFromPath('/clase'), 'es')
    assert.equal(localeFromPath('/clase/ver'), 'es')
    assert.equal(localeFromPath('/class'), 'en')
  })
})

describe('localizePath', () => {
  it('prefixes marketing pages in Spanish and removes the prefix in English', () => {
    assert.equal(localizePath('/pricing', 'es'), '/es/pricing')
    assert.equal(localizePath('/es/pricing', 'en'), '/pricing')
    assert.equal(localizePath('/pricing#build', 'es'), '/es/pricing#build')
    assert.equal(localizePath('/', 'es'), '/es')
    assert.equal(localizePath('/es', 'en'), '/')
  })
  it('keeps academy URLs on their existing language-specific paths', () => {
    assert.equal(localizePath('/class', 'es'), '/clase')
    assert.equal(localizePath('/clase', 'en'), '/class')
    assert.equal(localizePath('/class/watch', 'es'), '/clase/ver')
    assert.equal(localizePath('/clase/baja', 'en'), '/class/unsubscribe')
  })
  it('maps privacy onto /es/privacy and leaves /privacy in English', () => {
    assert.equal(localizePath('/privacy', 'es'), '/es/privacy')
    assert.equal(localizePath('/privacy?lang=es', 'es'), '/es/privacy')
    assert.equal(localizePath('/privacy?lang=es', 'en'), '/privacy')
    assert.equal(localizePath('/es/privacy', 'en'), '/privacy')
  })
  it('sends unfinished Spanish pages to the Spanish home, and book-a-call to mail', () => {
    assert.equal(localizePath('/about', 'es'), '/es')
    assert.equal(localizePath('/demo', 'es'), '/es')
    assert.equal(localizePath('/how-it-works', 'es'), '/es')
    assert.equal(localizePath('/apply', 'es'), 'mailto:clarence@yakini.digital?subject=' + encodeURIComponent('Quiero agendar una llamada'))
    assert.equal(localizePath('/contact', 'es'), 'mailto:clarence@yakini.digital?subject=' + encodeURIComponent('Quiero agendar una llamada'))
    assert.equal(localizePath('/about', 'en'), '/about')
    assert.equal(localizePath('/apply', 'en'), '/apply')
  })
  it('leaves tel and mailto links alone', () => {
    assert.equal(localizePath('mailto:hello@yakini.digital', 'es'), 'mailto:hello@yakini.digital')
    assert.equal(localizePath('tel:+13466232199', 'es'), 'tel:+13466232199')
  })
  it('prefixes portal URLs under /es and leaves other hosts alone', () => {
    assert.equal(
      localizeAbsolute('https://portal.yakini.digital/enter', 'es'),
      'https://portal.yakini.digital/es/enter',
    )
    assert.equal(
      localizeAbsolute('https://portal.yakini.digital/start', 'es'),
      'https://portal.yakini.digital/es/start',
    )
    assert.equal(
      localizeAbsolute('https://brsafoundation.org', 'es'),
      'https://brsafoundation.org',
    )
  })
})

describe('alternatesFor', () => {
  it('pairs English and Spanish URLs and points x-default at English', () => {
    const a = alternatesFor('/pricing')
    assert.equal(a.canonical, 'https://yakini.digital/pricing')
    assert.equal(a.languages.en, 'https://yakini.digital/pricing')
    assert.equal(a.languages.es, 'https://yakini.digital/es/pricing')
    assert.equal(a.languages['x-default'], 'https://yakini.digital/pricing')
    const es = alternatesFor('/es/pricing')
    assert.equal(es.canonical, 'https://yakini.digital/es/pricing')
  })
})

describe('browserSuggestsSpanish', () => {
  it('suggests Spanish from the first Accept-Language tag only', () => {
    assert.equal(browserSuggestsSpanish('es-MX,es;q=0.9,en;q=0.8'), true)
    assert.equal(browserSuggestsSpanish('es,en'), true)
    assert.equal(browserSuggestsSpanish('en-US,es;q=0.4'), false)
    assert.equal(browserSuggestsSpanish(null), false)
  })
})

describe('readLocaleCookie', () => {
  it('reads a remembered choice and ignores other cookies', () => {
    assert.equal(readLocaleCookie('yakini_lang=es; other=1'), 'es')
    assert.equal(readLocaleCookie('other=1'), null)
    assert.equal(readLocaleCookie('yakini_lang=fr'), null)
  })
})
