'use client'

import { usePathname } from 'next/navigation'
import {
  localeFromPath,
  localizePath,
  setLocaleCookie,
  type Locale,
} from '@/lib/i18n/locale'
import { shellCopy } from '@/lib/i18n/shell'

export function LangSwitch({ className = '' }: { className?: string }) {
  const path = usePathname() || '/'
  const locale: Locale = localeFromPath(path)
  const t = shellCopy(locale)
  const other: Locale = locale === 'es' ? 'en' : 'es'
  const href = localizePath(path, other)
  const label = other === 'es' ? t.switchToEs : t.switchToEn

  return (
    <a
      href={href}
      className={`yk-lang ${className}`.trim()}
      hrefLang={other}
      lang={other}
      aria-label={`${t.switchLabel}: ${label}`}
      onClick={() => setLocaleCookie(other)}
    >
      {label}
    </a>
  )
}
