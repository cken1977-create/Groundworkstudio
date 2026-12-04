import { ASSISTANT } from './assistant'
import { forSpeech } from './speech'
import { spokenLocale, type ChatLocale } from './language'

const TTS_URL = 'https://api.elevenlabs.io/v1/text-to-speech'

export function elevenLabsKey(): string {
  return (process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_API_KEY || '').trim()
}

export function hasElevenLabsKey(): boolean {
  return elevenLabsKey().length > 0
}

export function voiceId(): string {
  return (process.env.ELEVENLABS_VOICE_ID || ASSISTANT.elevenLabsVoiceId || 'XrExE9yKIg1WjnnlVkGX').trim()
}

/** Warm, low-latency spoken audio for a reply. Returns raw mp3 bytes, or null if no key / failure. */
export async function speakReply(text: string, timeoutMs = 8000, locale?: ChatLocale): Promise<Buffer | null> {
  if (!hasElevenLabsKey()) return null
  const spoken = forSpeech(text).slice(0, 600)
  if (!spoken) return null
  const lang = spokenLocale(text, locale)
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), timeoutMs)
  try {
    const body: {
      text: string
      model_id: string
      voice_settings: { stability: number; similarity_boost: number; style: number; use_speaker_boost: boolean }
      language_code?: string
    } = {
      text: spoken,
      model_id: process.env.ELEVENLABS_MODEL_ID || 'eleven_flash_v2_5',
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
    }
    // Flash v2.5 honors language_code. English turns stay on the previous body, with no language pin.
    if (lang === 'es') body.language_code = 'es'
    const res = await fetch(`${TTS_URL}/${encodeURIComponent(voiceId())}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: {
        'xi-api-key': elevenLabsKey(),
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify(body),
      signal: ac.signal,
    })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    return buf.length ? buf : null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}
