import { describe, expect, it } from 'vitest'
import { checkVoiceSpend, DEFAULT_VOICE_USD_PER_1K_CHARS, imageSpendConfigFromEnv, spendConfigFromEnv, textUsdCap, voiceSpendConfigFromEnv, voiceUsd } from './spend'
import { DESTINY_VOICE_ID, DESTINY_VOICE_MODEL, elevenLabsSpeaker, forSpeech, modelTakesLanguage, speechChars, VOICE_MAX_CHARS } from './voice'

describe('voice spend cap (its own share inside the overall AI cap, fails closed)', () => {
  it('is off unless the flag is exactly 1 and a cap above 0 is set', () => {
    expect(checkVoiceSpend(0, 0.01, voiceSpendConfigFromEnv({}))).toEqual({ allowed: false, reason: 'off' })
    expect(checkVoiceSpend(0, 0.01, voiceSpendConfigFromEnv({ AI_VOICE_ENABLED: 'true', AI_VOICE_DAILY_USD_CAP: '2' }))).toEqual({ allowed: false, reason: 'off' })
    expect(checkVoiceSpend(0, 0.01, voiceSpendConfigFromEnv({ AI_VOICE_ENABLED: '1' }))).toEqual({ allowed: false, reason: 'no_cap' })
    expect(checkVoiceSpend(0, 0.01, voiceSpendConfigFromEnv({ AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '0' }))).toEqual({ allowed: false, reason: 'no_cap' })
    expect(checkVoiceSpend(0, 0.01, voiceSpendConfigFromEnv({ AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: 'lots' }))).toEqual({ allowed: false, reason: 'no_cap' })
  })

  it('stops at the cap, counting the answer about to be read, and refuses unreadable totals', () => {
    const c = voiceSpendConfigFromEnv({ AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '1', AI_GLOBAL_DAILY_USD_CAP: '10' })
    expect(checkVoiceSpend(0.9, 0.09, c)).toEqual({ allowed: true })
    expect(checkVoiceSpend(0.95, 0.09, c)).toEqual({ allowed: false, reason: 'voice_cap' })
    expect(checkVoiceSpend(Number.NaN, 0.01, c)).toEqual({ allowed: false, reason: 'bad_usage' })
    expect(checkVoiceSpend(-1, 0.01, c)).toEqual({ allowed: false, reason: 'bad_usage' })
    expect(checkVoiceSpend(0, Number.POSITIVE_INFINITY, c)).toEqual({ allowed: false, reason: 'bad_usage' })
  })

  it('prices by character, with a safe default when no price (or a price of 0) is set', () => {
    expect(voiceSpendConfigFromEnv({}).usdPer1kChars).toBe(DEFAULT_VOICE_USD_PER_1K_CHARS)
    expect(voiceSpendConfigFromEnv({ AI_VOICE_PRICE_PER_1K_CHARS_USD: '0' }).usdPer1kChars).toBe(DEFAULT_VOICE_USD_PER_1K_CHARS)
    const c = voiceSpendConfigFromEnv({ AI_VOICE_PRICE_PER_1K_CHARS_USD: '0.2' })
    expect(voiceUsd(500, c)).toBeCloseTo(0.1)
    expect(voiceUsd(-5, c)).toBe(0)
  })

  it('sits inside the overall cap after images, and its share comes out of the text budget', () => {
    const env = { AI_GLOBAL_DAILY_USD_CAP: '10', AI_IMAGE_GENERATION_ENABLED: '1', AI_IMAGE_DAILY_USD_CAP: '6', AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '2' }
    expect(textUsdCap(env)).toBe(2)
    expect(spendConfigFromEnv(env).dailyUsdCap).toBe(2)
    expect(imageSpendConfigFromEnv(env).imageDailyUsdCap).toBe(6)
    // Voice can't take more than what images left.
    expect(voiceSpendConfigFromEnv({ ...env, AI_VOICE_DAILY_USD_CAP: '50' }).voiceDailyUsdCap).toBe(4)
    expect(textUsdCap({ ...env, AI_VOICE_DAILY_USD_CAP: '50' })).toBe(0)
    // Voice off: text keeps its share whatever the voice amount says.
    expect(textUsdCap({ AI_GLOBAL_DAILY_USD_CAP: '10', AI_VOICE_DAILY_USD_CAP: '3' })).toBe(10)
    expect(textUsdCap({ AI_GLOBAL_DAILY_USD_CAP: '10', AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '3' })).toBe(7)
  })
})

describe('forSpeech (what Destiny says out loud)', () => {
  it('says Yakini the right way and reads shortcuts and symbols in words', () => {
    expect(forSpeech('Ask Yakini about plans.')).toBe('Ask Yah-KEE-nee about plans.')
    expect(forSpeech('Use Ctrl+Z, or Ctrl+Shift+Z to redo.')).toBe('Use Control Z, or Control Shift Z to redo.')
    expect(forSpeech('Tap + Add, then ✕ to remove.')).toBe('Tap Add, then the X to remove.')
    expect(forSpeech('**Bold** and a link https://example.com here')).toBe('Bold and a link here')
  })
  it('never sends more than the limit, and cuts at a sentence when it can', () => {
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(' ')
    const out = forSpeech(long)
    expect(out.length).toBeLessThanOrEqual(VOICE_MAX_CHARS)
    expect(out.endsWith('.')).toBe(true)
    expect(speechChars(long)).toBe(out.length)
    expect(forSpeech('   ')).toBe('')
  })
})

describe('the voice provider (only used when voice is switched on)', () => {
  it('asks for Matilda on the fast model with the cleaned text, and returns mp3 bytes', async () => {
    let sent: { url: string; body: Record<string, unknown>; key: string } | null = null
    const fetchImpl = (async (url: string, init: RequestInit) => {
      sent = { url, body: JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)['xi-api-key'] }
      return new Response(new Uint8Array([0xff, 0xf3, 1, 2]), { status: 200 })
    }) as unknown as typeof fetch
    const out = await elevenLabsSpeaker({ apiKey: 'k', fetchImpl }).speak('Welcome to Yakini.')
    expect(out).toMatchObject({ mime: 'audio/mpeg', model: DESTINY_VOICE_MODEL, chars: 'Welcome to Yah-KEE-nee.'.length })
    expect(out.bytes.length).toBe(4)
    expect(sent!.url).toContain(`/v1/text-to-speech/${DESTINY_VOICE_ID}?`)
    expect(sent!.body).toMatchObject({ text: 'Welcome to Yah-KEE-nee.', model_id: DESTINY_VOICE_MODEL })
    expect(sent!.key).toBe('k')
  })
  it('throws (never returns half an answer) on no key, a bad voice id, an error or empty audio', async () => {
    const ok = (async () => new Response(new Uint8Array([1]), { status: 200 })) as unknown as typeof fetch
    await expect(elevenLabsSpeaker({ apiKey: '', fetchImpl: ok }).speak('Hi')).rejects.toThrow()
    await expect(elevenLabsSpeaker({ apiKey: 'k', voiceId: '../x', fetchImpl: ok }).speak('Hi')).rejects.toThrow()
    await expect(elevenLabsSpeaker({ apiKey: 'k', fetchImpl: ok }).speak('  ')).rejects.toThrow()
    const bad = (async () => new Response('no', { status: 401 })) as unknown as typeof fetch
    await expect(elevenLabsSpeaker({ apiKey: 'k', fetchImpl: bad }).speak('Hi')).rejects.toThrow(/401/)
    const empty = (async () => new Response(new Uint8Array([]), { status: 200 })) as unknown as typeof fetch
    await expect(elevenLabsSpeaker({ apiKey: 'k', fetchImpl: empty }).speak('Hi')).rejects.toThrow()
  })
})

describe('Destiny’s voice in Spanish (same voice, same model)', () => {
  const capture = () => {
    const sent: Record<string, unknown>[] = []
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)))
      return new Response(new Uint8Array([0xff, 0xf3, 1, 2]), { status: 200 })
    }) as unknown as typeof fetch
    return { sent, fetchImpl }
  }
  it('says Spanish answers the Spanish way', () => {
    expect(forSpeech('Pregunta a Yakini por los planes.', 'es')).toBe('Pregunta a Yakini por los planes.')
    expect(forSpeech('Usa Ctrl+Z o Ctrl+Shift+Z.', 'es')).toBe('Usa Control Z o Control Mayúscula Z.')
    expect(forSpeech('Toca ✕ para quitarlo.', 'es')).toBe('Toca la X para quitarlo.')
    expect(forSpeech('Ask Yakini.')).toBe('Ask Yah-KEE-nee.') // English unchanged
    expect(speechChars('Hola Yakini', 'es')).toBe('Hola Yakini'.length)
  })
  it('asks the fast model for Spanish with a language hint, on the same voice', async () => {
    const { sent, fetchImpl } = capture()
    const out = await elevenLabsSpeaker({ apiKey: 'k', fetchImpl }).speak('Toca la sección.', { lang: 'es' })
    expect(sent[0]).toMatchObject({ text: 'Toca la sección.', model_id: DESTINY_VOICE_MODEL, language_code: 'es' })
    expect(out.model).toBe(DESTINY_VOICE_MODEL)
    await elevenLabsSpeaker({ apiKey: 'k', fetchImpl }).speak('Tap the section.')
    expect(sent[1]).toMatchObject({ model_id: DESTINY_VOICE_MODEL, language_code: 'en' })
  })
  it('sends no language hint to a model that would refuse it', async () => {
    const { sent, fetchImpl } = capture()
    await elevenLabsSpeaker({ apiKey: 'k', model: 'eleven_multilingual_v2', fetchImpl }).speak('Hola.', { lang: 'es' })
    expect(sent[0]).not.toHaveProperty('language_code')
    expect(modelTakesLanguage('eleven_flash_v2_5')).toBe(true)
    expect(modelTakesLanguage('eleven_multilingual_v2')).toBe(false)
  })
})
