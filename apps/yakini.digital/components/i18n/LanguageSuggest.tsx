'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import {
  browserSuggestsSpanish,
  localeFromPath,
  localizePath,
  readLocaleCookie,
  setLocaleCookie,
} from '@/lib/i18n/locale'
import { shellCopy } from '@/lib/i18n/shell'

const DISMISS = 'yakini_lang_suggest_off'

/**
 * If the browser is Spanish, there is no saved choice, and the visitor is on an
 * English page, offer Spanish. Never redirect on their behalf.
 */
export function LanguageSuggest() {
  const path = usePathname() || '/'
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (localeFromPath(path) !== 'en') return
    if (readLocaleCookie(document.cookie)) return
    if (localStorage.getItem(DISMISS) === '1') return
    if (!browserSuggestsSpanish(navigator.language || navigator.languages?.[0])) return
    setOpen(true)
  }, [path])

  if (!open) return null
  const href = localizePath(path, 'es')
  const t = shellCopy('es')

  return (
    <div className="yk-lang-suggest" role="region" lang="es" aria-label={t.suggestTitle}>
      <div className="yk-lang-suggest-inner">
        <p>
          <strong>{t.suggestTitle}</strong> {t.suggestBody}
        </p>
        <div className="yk-lang-suggest-actions">
          <a
            href={href}
            className="yk-lang-suggest-cta"
            onClick={() => setLocaleCookie('es')}
          >
            {t.suggestCta}
          </a>
          <button
            type="button"
            className="yk-lang-suggest-no"
            onClick={() => {
              localStorage.setItem(DISMISS, '1')
              setLocaleCookie('en')
              setOpen(false)
            }}
          >
            {t.suggestDismiss}
          </button>
        </div>
      </div>
    </div>
  )
}
