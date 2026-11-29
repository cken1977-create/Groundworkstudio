import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { glueShortWords } from '@yakini/sections'
import { splitAccent, type SiteDoc } from '@yakini/site-schema'

/**
 * How many lines each clean hero headline takes on a phone, measured with the site's own inline
 * headline face (follow-up to PR 148). The clean look holds the phone headline box at its line
 * count, so a late face can never move the buttons under it. A fixed hold (3 lines on the
 * cinematic hero, 2 on the others) left an empty band under short headlines; holding the
 * measured count keeps the box exactly as tall as the headline.
 *
 * The phone measure is set in em/ch of the headline size (clean.css), so the line breaks do not
 * depend on the screen width: shaping the headline once with the face (harfbuzz, the engine
 * browsers use) and wrapping it at that measure gives the line count the browser draws.
 */
export type HoldFace = { normal: Buffer; italic?: Buffer }
/** Phone measures from clean.css: the cinematic hero `min(12ch, 5.6em)`, the others `9em`. */
export const PHONE_MEASURE = { cinematic: { ch: 12, em: 5.6 }, other: { em: 9 } } as const
const ID = /^[a-z0-9-]{1,40}$/

type Hb = {
  Blob: new (b: ArrayBuffer) => unknown
  Face: new (b: unknown) => { upem: number }
  Font: new (f: unknown) => unknown
  Buffer: new () => { addText(s: string): void; guessSegmentProperties(): void; getGlyphPositions(): { xAdvance: number }[] }
  shape(font: unknown, buffer: unknown): void
}
let hbModule: Promise<Hb> | null = null
const loadHb = () => {
  // Both come with subset-font (already used to cut the headline face); loaded at run time, never bundled.
  const req = createRequire(createRequire(join(process.cwd(), 'package.json')).resolve('subset-font'))
  hbModule ??= import(pathToFileURL(req.resolve('harfbuzzjs')).href) as Promise<Hb>
  return { hb: hbModule, convert: (req('fontverter') as { convert(b: Buffer, f: 'sfnt'): Promise<Buffer> }).convert }
}

/** A width function in em for one face (woff2 bytes), with the look's letter spacing. */
async function measurer(woff2: Buffer, trackingEm: number): Promise<(s: string) => number> {
  const { hb: hbP, convert } = loadHb()
  const hb = await hbP
  const sfnt = await convert(woff2, 'sfnt')
  const face = new hb.Face(new hb.Blob(sfnt.buffer.slice(sfnt.byteOffset, sfnt.byteOffset + sfnt.byteLength) as ArrayBuffer))
  const font = new hb.Font(face)
  return (s: string) => {
    if (!s) return 0
    const b = new hb.Buffer(); b.addText(s); b.guessSegmentProperties(); hb.shape(font, b)
    return b.getGlyphPositions().reduce((n, g) => n + g.xAdvance, 0) / face.upem + trackingEm * [...s].length
  }
}

/** The headline as drawn: the accent phrase marked, short words glued to the next (as HeadTxt does). */
export function drawnRuns(headline: string): { text: string; italic: boolean }[] {
  const p = splitAccent(headline)
  if (!p) return [{ text: headline, italic: false }]
  return [{ text: glueShortWords(p.before), italic: false }, { text: glueShortWords(p.accent), italic: true }, { text: glueShortWords(p.after), italic: false }].filter((r) => r.text)
}

/** Lines when wrapped at `maxEm`: breaks at ordinary spaces and after hyphens, like the browser. */
export function countLines(runs: { text: string; italic: boolean }[], maxEm: number, width: (s: string, italic: boolean) => number): number {
  // Pieces between break opportunities, each with its own width; a piece may span runs.
  type Piece = { w: number; space: number }
  const pieces: Piece[] = []
  let cur = 0, any = false
  for (const r of runs) {
    for (const part of r.text.split(/( )/)) {
      if (part === ' ') { pieces.push({ w: cur, space: width(' ', r.italic) }); cur = 0; any = false; continue }
      for (const seg of part.split(/(?<=[-‐–—])/)) {
        if (!seg) continue
        cur += width(seg, r.italic); any = true
        if (/[-‐–—]$/.test(seg)) { pieces.push({ w: cur, space: 0 }); cur = 0; any = false }
      }
    }
  }
  if (any || cur) pieces.push({ w: cur, space: 0 })
  let lines = 1, line = 0, pendingSpace = 0
  for (const p of pieces) {
    if (p.w === 0 && p.space) { pendingSpace = p.space; continue }
    if (line === 0) line = p.w
    else if (line + pendingSpace + p.w <= maxEm + 1e-6) line += pendingSpace + p.w
    else { lines++; line = p.w }
    pendingSpace = p.space
  }
  return lines
}

/**
 * CSS that holds each clean hero headline at its measured line count on phones (`--ys-hold`,
 * used by clean.css). Empty for other looks, which have no phone hold.
 */
export async function headlineHoldCss(doc: SiteDoc, face: HoldFace, trackingEm: number): Promise<string> {
  if (doc.style.preset !== 'clean') return ''
  const normal = await measurer(face.normal, trackingEm)
  const italic = face.italic ? await measurer(face.italic, trackingEm) : normal
  const width = (s: string, it: boolean) => (it ? italic(s) : normal(s))
  const ch = normal('0') - trackingEm // ch is the advance of "0" without letter spacing
  const rules: string[] = []
  for (const page of doc.pages) {
    const hero = page.sections.find((s) => s.type === 'hero' && !s.hidden)
    const headline = (hero?.props as { headline?: string } | undefined)?.headline
    if (!hero || !headline || headline.includes('[[') || !ID.test(hero.id)) continue
    const cine = hero.variant === 'cinematic'
    const max = cine ? Math.min(PHONE_MEASURE.cinematic.ch * ch, PHONE_MEASURE.cinematic.em) : PHONE_MEASURE.other.em
    const n = Math.min(6, countLines(drawnRuns(headline), max, width))
    rules.push(`.ys-site #${hero.id} ${cine ? '.ys-cine-headline' : '.ys-display'}{--ys-hold:${n}}`)
  }
  return [...new Set(rules)].join('')
}
