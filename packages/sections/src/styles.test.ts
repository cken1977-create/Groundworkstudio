import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The classic look stays the original stylesheet byte for byte (plan 6.1, spec 7.4). styles.css
 * imports the parts; base.css + sections/*.css + responsive.css, in import order, must equal the
 * pre-v2 stylesheet in __snapshots__/styles-v1.css. Design-v2 files may only add custom properties
 * (tokens.css), rules scoped to a data-preset (presets/*.css), or rules for variants that did not
 * exist in v1 (variants/*.css, e.g. the cinematic hero).
 */
const dir = __dirname
const imports = [...readFileSync(join(dir, 'styles.css'), 'utf8').matchAll(/@import '\.\/([^']+)';/g)].map((m) => m[1])
const read = (f: string) => readFileSync(join(dir, f), 'utf8')
/** Split a selector list on its top-level commas (not those inside :is(), :has() …). */
const topLevel = (sel: string) => {
  const out: string[] = []; let depth = 0, cur = ''
  for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { out.push(cur); cur = '' } else cur += ch }
  return [...out, cur]
}

describe('stylesheet parts', () => {
  it('classic = the original stylesheet, byte for byte', () => {
    const classic = imports.filter((f) => f !== 'tokens.css' && f !== 'editor.css' && f !== 'motion.css' && !f.startsWith('presets/') && !f.startsWith('variants/'))
    expect(classic.join('') ? classic.map(read).join('') : '').toBe(read('__snapshots__/styles-v1.css'))
  })
  it('tokens.css only sets custom properties on .ys-site', () => {
    const body = read('tokens.css').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const decl of body.replace(/^\s*\.ys-site\s*\{|\}\s*$/g, '').split(';').map((d) => d.trim()).filter(Boolean)) expect(decl, decl).toMatch(/^--ys-[a-z0-9-]+\s*:/)
  })
  it('presets: classic adds no rules; every other preset is scoped to its own data-preset', () => {
    expect(read('presets/classic.css').replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('')
    for (const name of ['signature', 'editorial', 'poster', 'craft', 'clean']) {
      const css = read(`presets/${name}.css`).replace(/\/\*[\s\S]*?\*\//g, '')
      const selectors = [...css.matchAll(/(^|[}\n])\s*([^@{}\s][^{}]*?)\s*\{/g)].map((m) => m[2].trim()).filter((s) => !/^(from|to|\d+%)$/.test(s))
      expect(selectors.length, name).toBeGreaterThan(8)
      for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) expect(part.trim(), `${name}: ${sel}`).toMatch(new RegExp(`^\\.ys-site\\[data-preset='${name}'\\]`))
    }
  })
  it('variant files only style variants and types that did not exist in v1', () => {
    const NEW = {
      'variants/hero-cinematic.css': /ys-v-cinematic|ys-cine-/,
      // D2: editorial-split, collage, chapters, editorial menu, mosaic, filmstrip, big-quote, image band, statement footer, ticker, stats, feature rows, alternating depth (never on classic pages).
      'variants/d2.css': /ys-v-(editorial-split|collage|chapters|editorial|mosaic|filmstrip|big-quote|image|statement)\b|ys-(ed|collage|chapter|pullquote|mosaic|film|bigquote|cta-(media|scrim|image-inner|headline)|footer-wordmark|ticker|stat|feature)|data-depth='raised'/,
      // Menu extras: sizes, availability labels, coming-soon items, section notes and pick-one groups (new menu fields, never on a classic page that doesn't use them).
      'variants/menu-options.css': /ys-mx-/,
    }
    for (const [file, re] of Object.entries(NEW)) {
      expect(imports, file).toContain(file)
      const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '')
      const selectors = [...css.matchAll(/(^|[}\n])\s*([^@{}\s][^{}]*?)\s*\{/g)].map((m) => m[2].trim()).filter((s) => !/^(from|to|\d+%)$/.test(s))
      for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) expect(part.trim(), `${file}: ${sel}`).toMatch(re)
    }
  })
  it('motion.css (D5): only behind reduced-motion and scroll-timeline support, only on pages that opt in', () => {
    expect(imports).toContain('motion.css')
    const css = read('motion.css').replace(/\/\*[\s\S]*?\*\//g, '')
    const kf = css.indexOf('@property')
    const rules = css.slice(0, kf)
    // One wrapper: no reduced-motion preference AND scroll-driven animation support. Nothing outside it but keyframes.
    expect(rules.trim()).toMatch(/^@media \(prefers-reduced-motion: no-preference\) \{\s*@supports \(animation-timeline: view\(\)\) \{[\s\S]*\}\s*\}$/)
    const inner = rules.replace(/^\s*@media[^{]*\{\s*@supports[^{]*\{/, '')
    const selectors = [...inner.matchAll(/(^|[}\n])\s*([^@{}\s][^{}]*?)\s*\{/g)].map((m) => m[2].trim())
    expect(selectors.length).toBeGreaterThan(15)
    for (const sel of selectors) for (const part of topLevel(sel)) expect(part.trim(), sel).toMatch(/^(\.ys-site\[data-motion(='(subtle|full)')?\]|\.ys-site:is\(\[data-motion='subtle'\], \[data-motion='full'\]\)|::view-transition-(group|old|new)\()/)
    // The first section (the hero) is never revealed: every reveal skips it.
    for (const m of inner.matchAll(/([^{}]+)\{[^{}]*animation: ys-progress\b/g)) for (const part of topLevel(m[1])) expect(part, m[1]).toContain('main > .ys-slot:not(:first-child)')
  })
  it('every reveal is scaled by the scroll arming, so nothing in the first screen is hidden on the first frame', () => {
    const css = read('motion.css').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/@property --ys-armed \{ syntax: '<number>'; inherits: true; initial-value: 0; \}/)
    expect(css).toMatch(/@property --ys-p \{ syntax: '<number>'; inherits: false; initial-value: 1; \}/)
    const blocks = [...css.matchAll(/\{([^{}]*animation: ys-progress[^{}]*)\}/g)].map((m) => m[1])
    expect(blocks.length).toBeGreaterThan(2)
    for (const b of blocks) {
      for (const d of b.split(';').map((x) => x.trim()).filter((x) => /^(opacity|translate|clip-path):/.test(x))) expect(d, d).toContain('var(--ys-armed) * (1 - var(--ys-p))')
    }
  })
  it('motion keyframes only animate opacity, transforms, clip-path and the header\'s paint (no layout, so no shift)', () => {
    const css = [...imports.map(read)].join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
    const ALLOWED = /^(--ys-(armed|p)|opacity|transform|translate|scale|rotate|clip-path|background-color|border-bottom-color|backdrop-filter|-webkit-backdrop-filter|box-shadow|filter)$/
    let n = 0
    for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
      for (const d of m[2].matchAll(/\{([^{}]*)\}/g)) for (const decl of d[1].split(';').map((x) => x.trim()).filter(Boolean)) {
        expect(decl.split(':')[0].trim(), `${m[1]}: ${decl}`).toMatch(ALLOWED); n++
      }
    }
    expect(n).toBeGreaterThan(8)
  })
  it('editor.css only restyles the editor-only placeholder marks and hints', () => {
    const css = read('editor.css').replace(/\/\*[\s\S]*?\*\//g, '')
    const selectors = [...css.matchAll(/(^|[}\n])\s*([^@{}\s][^{}]*?)\s*\{/g)].map((m) => m[2].trim())
    expect(selectors).toEqual(['.ys-site mark.ys-ph', '.ys-site p.ys-hint'])
  })
  it('no third-party URLs anywhere (R2)', () => {
    for (const f of ['styles.css', 'fonts.css', ...imports]) expect(read(f), f).not.toMatch(/url\(\s*['"]?https?:/i)
  })
})
