/**
 * Browser side of Destiny's voice in the Help tab (spec 10.4, 10.6), kept free of React so it can
 * be tested: speech-to-text support (the browser's own, free), and the "Read her answers aloud"
 * choice remembered on this device.
 */
export type SpeechRec = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start(): void
  stop(): void
}
export type SpeechRecCtor = new () => SpeechRec

/** The browser's speech-to-text, if it has one (Chrome, Edge and Safari do; Firefox doesn't). */
export function speechRecognition(win: unknown): SpeechRecCtor | undefined {
  if (!win || typeof win !== 'object') return undefined
  const w = win as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** What the person said, tidied and cut to the question limit. */
export function heardQuestion(transcript: string, max = 500): string {
  const t = String(transcript ?? '').replace(/\s+/g, ' ').trim()
  return t ? (t[0].toUpperCase() + t.slice(1)).slice(0, max) : ''
}

export const AUTO_SPEAK_KEY = 'yakini.helper.speak'
const CHANGED = 'yakini-helper-speak'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
function storage(): StorageLike | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null }
}

/** Off unless the person turned it on here. Asking out loud always gets a spoken answer. */
export function readAutoSpeak(s: StorageLike | null = storage()): boolean {
  try { return s?.getItem(AUTO_SPEAK_KEY) === '1' } catch { return false }
}

export function writeAutoSpeak(on: boolean, s: StorageLike | null = storage()): void {
  try { if (on) s?.setItem(AUTO_SPEAK_KEY, '1'); else s?.removeItem(AUTO_SPEAK_KEY) } catch { /* private mode: just this visit */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED))
}

export function subscribeAutoSpeak(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CHANGED, cb)
  window.addEventListener('storage', cb)
  return () => { window.removeEventListener(CHANGED, cb); window.removeEventListener('storage', cb) }
}

/** Plain words for the Help tab when audio can't play (never names a company). */
export const VOICE_TRY_AGAIN = 'Destiny’s voice didn’t come through. Please try again, or read her answer above.'
export const VOICE_OFFLINE = 'You seem to be offline, so Destiny can’t speak right now. Her answer is above.'
