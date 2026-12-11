import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SiteAssetFiles } from '@/lib/export/bundle'
import FONT_FILES from './font-files.json'

/** The site stylesheet and the font files of this site's font pair (all of their scripts). */
const SUBSETS = '(latin|latin-ext|cyrillic|cyrillic-ext|greek|greek-ext|vietnamese|math|symbols)'
export function siteAssetFiles(fontPair: string, dir = process.env.SITE_ASSETS_DIR ?? join(process.cwd(), 'public', '_site-assets')): SiteAssetFiles {
  const css = readFileSync(join(dir, 'site.css'), 'utf8')
  const keys = (FONT_FILES as Record<string, string[]>)[fontPair] ?? []
  const pats = keys.map((k) => { const [, family, style] = k.match(/^(.+)-(normal|italic)$/)!; return new RegExp(`^${family}-${SUBSETS}-(wght|\\d{3})-${style}\\.woff2$`) })
  const names = readdirSync(join(dir, 'fonts')).filter((n) => pats.some((p) => p.test(n))).sort()
  return { css, fonts: names.map((name) => ({ name, bytes: readFileSync(join(dir, 'fonts', name)) })) }
}
