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
export const VOICE_TRY_AGAIN_ES = 'La voz de Destiny no se escuchó. Inténtalo de nuevo o lee su respuesta arriba.'
export const VOICE_OFFLINE_ES = 'Parece que no tienes conexión, así que Destiny no puede hablar ahora. Su respuesta está arriba.'

/**
 * Studio language (English or Spanish). The studio has no account-level language yet, so the
 * person's pick is kept on this device (the English / Español switch in the Help tab); until they
 * pick, it follows the phone or browser language: any Spanish (es, es-MX, es-US…) gives Spanish.
 */
export type StudioLang = 'en' | 'es'
export const STUDIO_LANG_KEY = 'yakini.studio.lang'
const LANG_CHANGED = 'yakini-studio-lang'

export function langFromBrowser(nav: { language?: string; languages?: readonly string[] } | null | undefined): StudioLang {
  const first = String(nav?.languages?.[0] ?? nav?.language ?? '').trim().toLowerCase()
  return /^es(-|_|$)/.test(first) ? 'es' : 'en'
}

function browserNav(): { language?: string; languages?: readonly string[] } | null {
  return typeof navigator !== 'undefined' ? navigator : null
}

/** The person's pick on this device, else their browser's language. */
export function readStudioLang(s: StorageLike | null = storage(), nav = browserNav()): StudioLang {
  let picked: string | null = null
  try { picked = s?.getItem(STUDIO_LANG_KEY) ?? null } catch { picked = null }
  return picked === 'es' || picked === 'en' ? picked : langFromBrowser(nav)
}

export function writeStudioLang(lang: StudioLang, s: StorageLike | null = storage()): void {
  try { s?.setItem(STUDIO_LANG_KEY, lang) } catch { /* private mode: just this visit */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LANG_CHANGED))
}

export function subscribeStudioLang(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(LANG_CHANGED, cb)
  window.addEventListener('storage', cb)
  window.addEventListener('languagechange', cb)
  return () => { window.removeEventListener(LANG_CHANGED, cb); window.removeEventListener('storage', cb); window.removeEventListener('languagechange', cb) }
}

/** What the mic listens for: US English or US Spanish (the browser's speech-to-text codes). */
export function speechLang(lang: StudioLang): 'en-US' | 'es-US' {
  return lang === 'es' ? 'es-US' : 'en-US'
}

/** Every word the Help tab shows around Destiny, in each language (never names a company). */
export const HELP_STRINGS = {
  en: {
    title: 'Help from Destiny',
    intro: 'Ask how to do anything in the editor',
    introVoice: ', by typing or out loud',
    typing: 'Destiny is typing…',
    listening: 'Listening… ask your question.',
    questionLabel: 'Your question',
    placeholder: 'How do I change a photo?',
    askOutLoud: 'Ask out loud',
    stopListening: 'Stop listening',
    ask: 'Ask',
    listen: 'Listen',
    stop: 'Stop',
    gettingVoice: 'Getting her voice…',
    readAloud: 'Read every answer aloud',
    startTour: 'Start the tour',
    writtenTutorial: 'Written tutorial',
    languageLabel: 'Language',
    noAnswer: 'I couldn’t answer just now. The tutorial below covers every step.',
    offline: 'You seem to be offline. The tutorial below works without a connection once it’s open.',
    voiceTryAgain: VOICE_TRY_AGAIN,
    voiceOffline: VOICE_OFFLINE,
  },
  es: {
    title: 'Ayuda de Destiny',
    intro: 'Pregunta cómo hacer cualquier cosa en el editor',
    introVoice: ', escribiendo o en voz alta',
    typing: 'Destiny está escribiendo…',
    listening: 'Escuchando… haz tu pregunta.',
    questionLabel: 'Tu pregunta',
    placeholder: 'Ej.: cambiar una foto',
    askOutLoud: 'Preguntar en voz alta',
    stopListening: 'Dejar de escuchar',
    ask: 'Preguntar',
    listen: 'Escuchar',
    stop: 'Detener',
    gettingVoice: 'Preparando su voz…',
    readAloud: 'Leer cada respuesta en voz alta',
    startTour: 'Empezar el recorrido',
    writtenTutorial: 'Tutorial escrito',
    languageLabel: 'Idioma',
    noAnswer: 'No pude responder en este momento. El tutorial de abajo cubre cada paso.',
    offline: 'Parece que no tienes conexión. El tutorial de abajo funciona sin conexión una vez abierto.',
    voiceTryAgain: VOICE_TRY_AGAIN_ES,
    voiceOffline: VOICE_OFFLINE_ES,
  },
} as const satisfies Record<StudioLang, Record<string, string>>

export type HelpStrings = (typeof HELP_STRINGS)[StudioLang]
export const helpStrings = (lang: StudioLang): HelpStrings => HELP_STRINGS[lang === 'es' ? 'es' : 'en']
