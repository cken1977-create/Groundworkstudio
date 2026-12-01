/**
 * Destiny's voice in the editor's Help tab (spec 10.6, 6.1): her written answer, read aloud in the
 * same voice as on yakini.digital (Matilda). Spends money per character, so it is off unless
 * AI_VOICE_ENABLED=1 and a daily voice dollar cap above 0 is set (see voiceSpendConfigFromEnv).
 *
 * Nothing here is customer-facing: the provider name stays in server code and env names.
 */

/** Matilda, the voice Destiny already uses on yakini.digital. ELEVENLABS_VOICE_ID overrides it. */
export const DESTINY_VOICE_ID = 'XrExE9yKIg1WjnnlVkGX'
/** The fast, low-cost speech model (same as yakini.digital). ELEVENLABS_MODEL_ID overrides it. */
export const DESTINY_VOICE_MODEL = 'eleven_flash_v2_5'
/** Longest text read aloud in one go (her answers are at most ~4 short sentences). */
export const VOICE_MAX_CHARS = 600
export const VOICE_TIMEOUT_MS = 10_000

const TTS_URL = 'https://api.elevenlabs.io/v1/text-to-speech'

/** The languages she reads aloud in (same voice and model for both). */
export type VoiceLang = 'en' | 'es'
/** Models that accept a language hint; any other model gets none (it would be refused). */
const LANGUAGE_HINT_MODELS = new Set(['eleven_flash_v2_5', 'eleven_turbo_v2_5'])
export const modelTakesLanguage = (model: string) => LANGUAGE_HINT_MODELS.has(model)

/**
 * Text as it should be spoken: same words as on screen, but "Yakini" said yah-KEE-nee, keyboard
 * shortcuts and symbols said in words, and nothing longer than VOICE_MAX_CHARS (cut at a sentence).
 */
export function forSpeech(text: string, lang: VoiceLang = 'en'): string {
  const es = lang === 'es'
  let t = String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    // Spanish already says Yakini as ya-KEE-nee from the spelling; the respelling would sound English.
    .replace(/\bYakini\b/g, es ? 'Yakini' : 'Yah-KEE-nee')
    .replace(/\bCtrl\+Shift\+Z\b/gi, es ? 'Control Mayúscula Z' : 'Control Shift Z')
    .replace(/\bCtrl\+Z\b/gi, 'Control Z')
    .replace(/✕/g, es ? 'la X' : 'the X')
    .replace(/\+ ?Add\b/g, 'Add')
    .replace(/[*_#`>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length > VOICE_MAX_CHARS) {
    const cut = t.slice(0, VOICE_MAX_CHARS)
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))
    t = end > VOICE_MAX_CHARS / 3 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '')
  }
  return t
}

/** Characters billed for speaking `text` (what forSpeech sends). */
export const speechChars = (text: string, lang: VoiceLang = 'en') => forSpeech(text, lang).length

export type Speaker = {
  /** mp3 bytes for the text. Throws on any failure (no audio is better than wrong audio). */
  speak(text: string, opts?: { lang?: VoiceLang }): Promise<{ bytes: Buffer; mime: 'audio/mpeg'; model: string; chars: number }>
}

export function elevenLabsSpeaker(opts: { apiKey: string; voiceId?: string; model?: string; timeoutMs?: number; fetchImpl?: typeof fetch }): Speaker {
  const f = opts.fetchImpl ?? fetch
  const voiceId = (opts.voiceId || DESTINY_VOICE_ID).trim()
  const model = (opts.model || DESTINY_VOICE_MODEL).trim()
  return {
    async speak(text, say) {
      if (!opts.apiKey) throw new Error('voice not configured')
      if (!/^[A-Za-z0-9]{8,40}$/.test(voiceId)) throw new Error('bad voice id')
      const lang: VoiceLang = say?.lang === 'es' ? 'es' : 'en'
      const spoken = forSpeech(text, lang)
      if (!spoken) throw new Error('nothing to say')
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? VOICE_TIMEOUT_MS)
      try {
        const res = await f(`${TTS_URL}/${encodeURIComponent(voiceId)}?output_format=mp3_44100_64`, {
          method: 'POST',
          headers: { 'xi-api-key': opts.apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({
            text: spoken,
            model_id: model,
            ...(modelTakesLanguage(model) ? { language_code: lang } : {}),
            voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
          }),
          signal: ac.signal,
        })
        if (!res.ok) throw new Error(`voice failed (${res.status})`)
        const bytes = Buffer.from(await res.arrayBuffer())
        if (!bytes.length) throw new Error('voice empty')
        return { bytes, mime: 'audio/mpeg', model, chars: spoken.length }
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
