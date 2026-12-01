import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { forSpeech, voiceSpendConfigFromEnv, type Speaker, type VoiceLang, type VoiceSpendConfig } from '@yakini/ai'
import { realSpeaker } from './ai'
import type { Runtime } from './runtime'

/**
 * Destiny's voice in the Help tab (spec 10.6). Off unless switched on (flag, cap and key; see
 * realSpeaker). Test mode uses a free, silent speaker so the whole path runs in CI with no network
 * and no cost, and follows the same AI_VOICE_* switches as production.
 */
/** What the Help tab shows when her voice can't play (never names a company). */
export const VOICE_OFF = 'Destiny’s voice isn’t on right now. Her written answers still work.'
export const VOICE_RESTING = 'Destiny’s voice is resting until tomorrow. Her written answers still work.'
export const VOICE_BUSY = 'That’s a lot of listening for now. Her written answers are right above.'
export const VOICE_FAILED = 'Destiny’s voice didn’t come through. Please try again, or read her answer above.'

/** The same lines in each language the Help tab speaks. */
export const VOICE_MESSAGES: Record<VoiceLang, { off: string; resting: string; busy: string; failed: string }> = {
  en: { off: VOICE_OFF, resting: VOICE_RESTING, busy: VOICE_BUSY, failed: VOICE_FAILED },
  es: {
    off: 'La voz de Destiny no está activa ahora. Sus respuestas escritas siguen funcionando.',
    resting: 'La voz de Destiny está descansando hasta mañana. Sus respuestas escritas siguen funcionando.',
    busy: 'Es mucho escuchar por ahora. Sus respuestas escritas están justo arriba.',
    failed: 'La voz de Destiny no se escuchó. Inténtalo de nuevo o lee su respuesta arriba.',
  },
}

export type Voice = { speaker: Speaker; spend: VoiceSpendConfig }

export function voiceFor(rt: Pick<Runtime, 'testMode'>, env: Record<string, string | undefined> = process.env): Voice | null {
  const spend = voiceSpendConfigFromEnv(env)
  if (!spend.enabled || !(spend.voiceDailyUsdCap > 0)) return null
  if (rt.testMode) return { speaker: testSpeaker(), spend }
  const speaker = realSpeaker()
  return speaker ? { speaker, spend } : null
}

/** A quarter second of silent mp3: enough for the browser test to play something real. */
const SILENT_MP3 = Buffer.from('/+MYxAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxDsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxHYAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV/+MYxLEAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV', 'base64')

export function testSpeaker(): Speaker {
  return {
    async speak(text, opts) {
      if (text.includes('voice-fail-test')) throw new Error('test voice failure')
      const spoken = forSpeech(text, opts?.lang === 'es' ? 'es' : 'en')
      if (!spoken) throw new Error('nothing to say')
      return { bytes: SILENT_MP3, mime: 'audio/mpeg', model: 'test-voice', chars: spoken.length }
    },
  }
}

/**
 * Only words Destiny herself said can be read aloud: the Help route signs each answer it sends for
 * this site, and the speak route checks the signature. That keeps the voice from being used to read
 * out anything a visitor types. The key is derived from the server's IP pepper, never sent anywhere.
 */
function key(pepper: string): Buffer {
  return createHmac('sha256', pepper).update('destiny-voice-v1').digest()
}

export function signSpoken(pepper: string, siteId: string, text: string): string {
  return createHmac('sha256', key(pepper)).update(`${siteId}\n${text}`).digest('base64url')
}

export function spokenSignatureOk(pepper: string, siteId: string, text: string, token: string): boolean {
  const want = Buffer.from(signSpoken(pepper, siteId, text))
  const got = Buffer.from(String(token ?? ''))
  return got.length === want.length && timingSafeEqual(got, want)
}
