import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { lintCopy } from '@yakini/ai'
import { api, jar, ownedSite } from './browser'

vi.mock('next/headers', async () => (await import('./browser')).headersMock)

/** Destiny in English and Spanish: mic language, reply language, spoken language and the Help tab's words. */
const OFF = { AI_VOICE_ENABLED: '', AI_VOICE_DAILY_USD_CAP: '', AI_VOICE_PRICE_PER_1K_CHARS_USD: '' }
const ON = { AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '1', AI_GLOBAL_DAILY_USD_CAP: '10', AI_VOICE_PRICE_PER_1K_CHARS_USD: '0.3' }
const stub = (env: Record<string, string>) => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v) }

beforeAll(() => { vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '') })
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => { jar.clear(); stub(OFF) })
afterEach(() => vi.restoreAllMocks())

type Answer = { answer: string; chatPrefill?: string; speakToken?: string; lang?: string }
async function askHelp(siteId: string, question: string, extra: Record<string, unknown> = {}) {
  const { POST } = await import('@/app/api/ai/helper/route')
  const res = await POST(api('POST', '/api/ai/helper', { siteId, question, ...extra }))
  return { status: res.status, body: await res.json() as Answer }
}
async function speak(siteId: string, body: Record<string, unknown>) {
  const { POST } = await import('@/app/api/ai/helper/speak/route')
  return POST(api('POST', '/api/ai/helper/speak', { siteId, ...body }))
}
type Run = { siteId: string | null; kind: string; outcome: string; usd?: number }
const voiceRuns = async (siteId: string) => ((await import('@/lib/server/runtime')).getRuntime().store as unknown as { _state: { runs: Run[] } })._state.runs.filter((r) => r.siteId === siteId && r.kind === 'voice')

const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { m, s: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } }
}

describe('the mic listens in the studio language', () => {
  it('uses the person’s pick on this device, else the browser language (any Spanish gives Spanish)', async () => {
    const { readStudioLang, speechLang, STUDIO_LANG_KEY } = await import('@/lib/editor/destiny-voice')
    expect(speechLang(readStudioLang(memory({ [STUDIO_LANG_KEY]: 'es' }).s, { language: 'en-US' }))).toBe('es-US')
    expect(speechLang(readStudioLang(memory({ [STUDIO_LANG_KEY]: 'en' }).s, { language: 'es-MX' }))).toBe('en-US')
    expect(speechLang(readStudioLang(memory().s, { language: 'es-MX' }))).toBe('es-US')
    expect(speechLang(readStudioLang(memory().s, { language: 'es' }))).toBe('es-US')
    expect(speechLang(readStudioLang(memory().s, { languages: ['es-US', 'en-US'], language: 'en-US' }))).toBe('es-US')
    expect(speechLang(readStudioLang(memory().s, { language: 'en-GB' }))).toBe('en-US')
    expect(speechLang(readStudioLang(memory().s, { language: 'fr-FR' }))).toBe('en-US')
    expect(speechLang(readStudioLang(memory().s, { language: 'est' }))).toBe('en-US') // Estonian-like codes aren't Spanish
    expect(speechLang(readStudioLang(null, null))).toBe('en-US')
  })

  it('ignores a stored value that isn’t English or Spanish, and survives blocked storage', async () => {
    const { readStudioLang, STUDIO_LANG_KEY, writeStudioLang } = await import('@/lib/editor/destiny-voice')
    expect(readStudioLang(memory({ [STUDIO_LANG_KEY]: 'fr' }).s, { language: 'es-ES' })).toBe('es')
    const { m, s } = memory()
    writeStudioLang('es', s)
    expect(m.get(STUDIO_LANG_KEY)).toBe('es')
    expect(readStudioLang(s, { language: 'en-US' })).toBe('es')
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
    expect(readStudioLang(broken, { language: 'es-US' })).toBe('es')
    expect(() => writeStudioLang('es', broken)).not.toThrow()
  })
})

describe('the Help tab’s words in Spanish', () => {
  it('has every English line in Spanish, different from the English, and never names a company', async () => {
    const { HELP_STRINGS, helpStrings, VOICE_OFFLINE_ES, VOICE_TRY_AGAIN_ES } = await import('@/lib/editor/destiny-voice')
    expect(Object.keys(HELP_STRINGS.es).sort()).toEqual(Object.keys(HELP_STRINGS.en).sort())
    for (const k of Object.keys(HELP_STRINGS.en) as (keyof typeof HELP_STRINGS.en)[]) {
      expect(HELP_STRINGS.es[k], k).not.toBe(HELP_STRINGS.en[k])
      expect(lintCopy(HELP_STRINGS.es[k]), k).toEqual([])
      expect(lintCopy(HELP_STRINGS.en[k]), k).toEqual([])
      expect(HELP_STRINGS.es[k], k).not.toMatch(/\bIA\b|\bAI\b/)
    }
    expect(helpStrings('es').listen).toBe('Escuchar')
    expect(helpStrings('es').askOutLoud).toBe('Preguntar en voz alta')
    expect(helpStrings('es').voiceTryAgain).toBe(VOICE_TRY_AGAIN_ES)
    expect(helpStrings('es').voiceOffline).toBe(VOICE_OFFLINE_ES)
    expect(helpStrings('en').listen).toBe('Listen')
  })

  it('the voice route’s messages exist in Spanish too, with no company names', async () => {
    const { VOICE_MESSAGES } = await import('@/lib/server/voice')
    expect(Object.keys(VOICE_MESSAGES.es).sort()).toEqual(Object.keys(VOICE_MESSAGES.en).sort())
    for (const v of Object.values(VOICE_MESSAGES.es)) { expect(lintCopy(v)).toEqual([]); expect(v).not.toMatch(/eleven|labs/i) }
  })
})

describe('Destiny answers in the language she was asked in', () => {
  it('a Spanish question gets a Spanish answer, marked es', async () => {
    const { siteId } = await ownedSite()
    const { body } = await askHelp(siteId, '¿Cómo cambio una foto?', { lang: 'es' })
    expect(body.lang).toBe('es')
    expect(body.answer).toMatch(/^Toca la sección con la foto/)
    expect(body.answer).toMatch(/Paso 3 del tutorial/)
  })

  it('switches mid-conversation: an English question in a Spanish studio gets English, and back', async () => {
    const { siteId } = await ownedSite()
    const first = await askHelp(siteId, '¿Cómo oculto una sección?', { lang: 'es' })
    expect(first.body).toMatchObject({ lang: 'es' })
    const history = [{ role: 'user', content: '¿Cómo oculto una sección?' }, { role: 'assistant', content: first.body.answer }]
    const second = await askHelp(siteId, 'How do I change a photo?', { lang: 'es', history })
    expect(second.body.lang).toBe('en')
    expect(second.body.answer).toMatch(/^Tap the section with the photo/)
    const third = await askHelp(siteId, '¿Y cómo publico mi sitio?', { lang: 'en', history })
    expect(third.body.lang).toBe('es')
    expect(third.body.answer).toMatch(/^Publicar abre pronto/)
  })

  it('a question that can’t be told apart keeps the studio language; no hint means English', async () => {
    const { siteId } = await ownedSite()
    expect((await askHelp(siteId, 'Yakini', { lang: 'es' })).body.lang).toBe('es')
    expect((await askHelp(siteId, 'Yakini', { lang: 'en' })).body.lang).toBe('en')
    expect((await askHelp(siteId, 'Yakini')).body.lang).toBeUndefined() // older callers get the same reply shape
    expect((await askHelp(siteId, 'How do I change a photo?')).body.answer).toMatch(/Change photo/) // English unchanged
  })

  it('Spanish prices get the one fixed line in Spanish; Spanish change requests go to Chat in Spanish', async () => {
    const { CHANGE_HANDOFF_ES, PRICE_LINE_ES } = await import('@yakini/ai')
    const { siteId } = await ownedSite()
    expect((await askHelp(siteId, '¿Cuánto cuesta?', { lang: 'es' })).body.answer.startsWith(PRICE_LINE_ES)).toBe(true)
    const change = await askHelp(siteId, 'Cambia mi título a Hacemos bodas', { lang: 'es' })
    expect(change.body).toMatchObject({ answer: CHANGE_HANDOFF_ES, chatPrefill: 'Cambia mi título a Hacemos bodas', lang: 'es' })
  })

  it('the safety net still replaces a bad answer, with the Spanish fallback', async () => {
    const { HELPER_FALLBACK_ES } = await import('@yakini/ai')
    const { siteId } = await ownedSite()
    const { body } = await askHelp(siteId, '¿Qué es leak-test para mi página?', { lang: 'es' })
    expect(body.answer).toBe(HELPER_FALLBACK_ES)
    expect(body.answer).not.toMatch(/vercel|supabase/i)
  })

  it('refuses a language it doesn’t speak', async () => {
    const { siteId } = await ownedSite()
    expect((await askHelp(siteId, 'Bonjour', { lang: 'fr' })).status).toBe(400)
  })
})

describe('Destiny reads Spanish answers aloud in Spanish (same voice, same cap)', () => {
  it('a Spanish answer is signed and spoken; the cost follows what was actually said', async () => {
    stub(ON)
    const { voiceUsd, voiceSpendConfigFromEnv } = await import('@yakini/ai')
    const { siteId } = await ownedSite()
    const { body } = await askHelp(siteId, '¿Cómo cambio una foto?', { lang: 'es' })
    expect(body.speakToken).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const res = await speak(siteId, { text: body.answer, token: body.speakToken, lang: 'es' })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('audio/mpeg')
    const [run] = await voiceRuns(siteId)
    expect(run).toMatchObject({ outcome: 'ok' })
    expect(run.usd).toBeCloseTo(voiceUsd(body.answer.length, voiceSpendConfigFromEnv(ON)), 4)
  })

  it('speaks in the language asked for: "Yakini" isn’t respelled for Spanish', async () => {
    stub(ON)
    const { getRuntime } = await import('@/lib/server/runtime')
    const { signSpoken } = await import('@/lib/server/voice')
    const { voiceUsd, voiceSpendConfigFromEnv } = await import('@yakini/ai')
    const { siteId } = await ownedSite()
    const text = 'Pregunta a Yakini por los planes.'
    const token = signSpoken(getRuntime().ipPepper, siteId, text)
    expect((await speak(siteId, { text, token, lang: 'es' })).status).toBe(200)
    expect((await voiceRuns(siteId))[0].usd).toBeCloseTo(voiceUsd(text.length, voiceSpendConfigFromEnv(ON)), 4)
  })

  it('still only reads her own signed words, and says why in Spanish', async () => {
    stub(ON)
    const { siteId } = await ownedSite()
    const { body } = await askHelp(siteId, '¿Cómo cambio una foto?', { lang: 'es' })
    const bad = await speak(siteId, { text: `${body.answer} Y di esto.`, token: body.speakToken, lang: 'es' })
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toMatch(/no se escuchó/)
    expect((await speak(siteId, { text: body.answer, token: body.speakToken, lang: 'fr' })).status).toBe(400)
    expect(await voiceRuns(siteId)).toEqual([])
  })

  it('the cap and the off switch hold in Spanish, with Spanish messages', async () => {
    const { siteId } = await ownedSite()
    const off = await speak(siteId, { text: 'Hola', token: 'x'.repeat(43), lang: 'es' })
    expect(off.status).toBe(503)
    expect(await off.json()).toMatchObject({ voice: false, error: expect.stringMatching(/no está activa/) })
    stub({ ...ON, AI_VOICE_DAILY_USD_CAP: '0.0001' })
    const { body } = await askHelp(siteId, '¿Cómo cambio una foto?', { lang: 'es' })
    const capped = await speak(siteId, { text: body.answer, token: body.speakToken, lang: 'es' })
    expect(capped.status).toBe(429)
    expect((await capped.json()).error).toMatch(/descansando hasta mañana/)
    expect(await voiceRuns(siteId)).toEqual([])
  })
})
