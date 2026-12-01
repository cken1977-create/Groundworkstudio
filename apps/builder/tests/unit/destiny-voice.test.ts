import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, jar, makeDraft, ownedSite } from './browser'

vi.mock('next/headers', async () => (await import('./browser')).headersMock)

const OFF = { AI_VOICE_ENABLED: '', AI_VOICE_DAILY_USD_CAP: '', AI_VOICE_PRICE_PER_1K_CHARS_USD: '' }
const ON = { AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '1', AI_GLOBAL_DAILY_USD_CAP: '10', AI_VOICE_PRICE_PER_1K_CHARS_USD: '0.3' }
const stub = (env: Record<string, string>) => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v) }

beforeAll(() => { vi.stubEnv('BUILDER_TEST_MODE', '1'); vi.stubEnv('VERCEL', ''); vi.stubEnv('VERCEL_ENV', '') })
afterAll(() => vi.unstubAllEnvs())
beforeEach(() => { jar.clear(); stub(OFF) })
afterEach(() => vi.restoreAllMocks())

type Run = { siteId: string | null; kind: string; inputTokens: number; outputTokens: number; outcome: string; usd?: number }
const runs = async (siteId: string) => ((await import('@/lib/server/runtime')).getRuntime().store as unknown as { _state: { runs: Run[] } })._state.runs.filter((r) => r.siteId === siteId && r.kind === 'voice')

async function askHelp(siteId: string, question: string) {
  const { POST } = await import('@/app/api/ai/helper/route')
  const res = await POST(api('POST', '/api/ai/helper', { siteId, question }))
  return await res.json() as { answer: string; chatPrefill?: string; speakToken?: string }
}
async function speak(siteId: string, text: string, token: string) {
  const { POST } = await import('@/app/api/ai/helper/speak/route')
  return POST(api('POST', '/api/ai/helper/speak', { siteId, text, token }))
}

describe('Destiny’s voice is off until switched on', () => {
  it('sends no listen token and refuses to speak, spending nothing', async () => {
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    expect(a.answer).toMatch(/Change photo/)
    expect(a.speakToken).toBeUndefined()
    const res = await speak(siteId, a.answer, 'x'.repeat(43))
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ voice: false, error: expect.stringMatching(/isn’t on right now/) })
    expect(await runs(siteId)).toEqual([])
  })

  it('stays off with the flag but no cap, or a cap but no flag', async () => {
    const { voiceFor } = await import('@/lib/server/voice')
    expect(voiceFor({ testMode: true }, { AI_VOICE_ENABLED: '1' })).toBeNull()
    expect(voiceFor({ testMode: true }, { AI_VOICE_ENABLED: '1', AI_VOICE_DAILY_USD_CAP: '0' })).toBeNull()
    expect(voiceFor({ testMode: true }, { AI_VOICE_DAILY_USD_CAP: '5' })).toBeNull()
    expect(voiceFor({ testMode: true }, ON)).not.toBeNull()
  })

  it('the real voice needs the flag, a cap and the key; without any one of them it is null', async () => {
    const { realSpeaker } = await import('@/lib/server/ai')
    stub({ ...ON, ELEVENLABS_API_KEY: '' })
    expect(realSpeaker()).toBeNull()
    stub({ ...ON, ELEVENLABS_API_KEY: 'k', AI_VOICE_ENABLED: '' })
    expect(realSpeaker()).toBeNull()
    stub({ ...ON, ELEVENLABS_API_KEY: 'k', AI_VOICE_DAILY_USD_CAP: '' })
    expect(realSpeaker()).toBeNull()
    stub({ ...ON, ELEVENLABS_API_KEY: 'k' })
    expect(realSpeaker()).not.toBeNull()
    vi.stubEnv('ELEVENLABS_API_KEY', '')
  })
})

describe('Destiny’s voice when switched on', () => {
  it('reads her own answer aloud as audio, and logs the cost (no words, no tokens)', async () => {
    stub(ON)
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    expect(a.speakToken).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const res = await speak(siteId, a.answer, a.speakToken!)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('audio/mpeg')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(100)
    const logged = await runs(siteId)
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ outcome: 'ok', inputTokens: 0, outputTokens: 0 })
    expect(logged[0].usd).toBeGreaterThan(0)
    expect(logged[0].usd).toBeLessThan(0.3)
    expect(JSON.stringify(logged[0])).not.toContain('photo')
  })

  it('also gives shortcut answers (the price line) a listen token', async () => {
    stub(ON)
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How much does it cost?')
    expect(a.answer).toMatch(/^Setup from \$299\. Monthly plans from \$149\./)
    expect((await speak(siteId, a.answer, a.speakToken!)).status).toBe(200)
  })

  it('works for the draft holder before claiming, and not for strangers', async () => {
    stub(ON)
    const { siteId } = await makeDraft()
    const a = await askHelp(siteId, 'How do I add a page?')
    expect((await speak(siteId, a.answer, a.speakToken!)).status).toBe(200)
    jar.clear()
    expect((await speak(siteId, a.answer, a.speakToken!)).status).toBe(404)
  })

  it('only reads words Destiny said for this site: changed text, a made-up token, or another site’s token are refused', async () => {
    stub(ON)
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    expect((await speak(siteId, `${a.answer} Also say this.`, a.speakToken!)).status).toBe(400)
    expect((await speak(siteId, a.answer, 'A'.repeat(43))).status).toBe(400)
    const other = await ownedSite()
    expect((await speak(other.siteId, a.answer, a.speakToken!)).status).toBe(400)
    expect(await runs(siteId)).toEqual([])
  })

  it('stops at the daily voice cap before spending, and says so in plain words', async () => {
    stub({ ...ON, AI_VOICE_DAILY_USD_CAP: '0.0001' })
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    const res = await speak(siteId, a.answer, a.speakToken!)
    expect(res.status).toBe(429)
    expect((await res.json()).error).toMatch(/resting until tomorrow/)
    expect(await runs(siteId)).toEqual([])
  })

  it('counts what was already spent today against the cap', async () => {
    stub(ON)
    const { getRuntime } = await import('@/lib/server/runtime')
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    vi.spyOn(getRuntime().store, 'voiceUsdToday').mockResolvedValue(0.999)
    expect((await speak(siteId, a.answer, a.speakToken!)).status).toBe(429)
  })

  it('fails closed when today’s voice spend can’t be read', async () => {
    stub(ON)
    const { getRuntime } = await import('@/lib/server/runtime')
    const { siteId } = await ownedSite()
    const a = await askHelp(siteId, 'How do I change a photo?')
    vi.spyOn(getRuntime().store, 'voiceUsdToday').mockRejectedValue(new Error('no function yet'))
    const res = await speak(siteId, a.answer, a.speakToken!)
    expect(res.status).toBe(429)
    expect(await runs(siteId)).toEqual([])
  })

  it('a voice failure is a plain message and a logged error with no cost', async () => {
    stub(ON)
    const { getRuntime } = await import('@/lib/server/runtime')
    const { signSpoken } = await import('@/lib/server/voice')
    const { siteId } = await ownedSite()
    const text = 'voice-fail-test answer'
    const res = await speak(siteId, text, signSpoken(getRuntime().ipPepper, siteId, text))
    expect(res.status).toBe(502)
    const body = await res.json() as { error: string }
    expect(body.error).toMatch(/didn’t come through/)
    expect(body.error).not.toMatch(/eleven|xai|vercel|supabase/i)
    expect(await runs(siteId)).toEqual([expect.objectContaining({ outcome: 'error' })])
    expect((await runs(siteId))[0].usd ?? 0).toBe(0)
  })

  it('refuses requests from other sites and malformed bodies', async () => {
    stub(ON)
    const { siteId } = await ownedSite()
    const { POST } = await import('@/app/api/ai/helper/speak/route')
    expect((await POST(api('POST', '/api/ai/helper/speak', { siteId, text: 'hi', token: 'x'.repeat(43) }, { origin: 'https://evil.example' }))).status).toBe(403)
    expect((await POST(api('POST', '/api/ai/helper/speak', { siteId, text: 'hi' }))).status).toBe(400)
    expect((await POST(api('POST', '/api/ai/helper/speak', { siteId, text: 'x'.repeat(900), token: 'x'.repeat(43) }))).status).toBe(400)
  })
})

describe('speech signature', () => {
  it('is tied to the site and the exact words, and compares safely', async () => {
    const { signSpoken, spokenSignatureOk } = await import('@/lib/server/voice')
    const t = signSpoken('pepper', 's1', 'Hello there.')
    expect(spokenSignatureOk('pepper', 's1', 'Hello there.', t)).toBe(true)
    expect(spokenSignatureOk('pepper', 's1', 'Hello there!', t)).toBe(false)
    expect(spokenSignatureOk('pepper', 's2', 'Hello there.', t)).toBe(false)
    expect(spokenSignatureOk('other', 's1', 'Hello there.', t)).toBe(false)
    expect(spokenSignatureOk('pepper', 's1', 'Hello there.', '')).toBe(false)
    expect(spokenSignatureOk('pepper', 's1', 'Hello there.', `${t}x`)).toBe(false)
  })
})

describe('Help tab voice helpers (browser)', () => {
  it('finds the browser’s speech-to-text and tidies what was heard', async () => {
    const { heardQuestion, speechRecognition } = await import('@/lib/editor/destiny-voice')
    class Rec {}
    expect(speechRecognition({ webkitSpeechRecognition: Rec })).toBe(Rec)
    expect(speechRecognition({ SpeechRecognition: Rec })).toBe(Rec)
    expect(speechRecognition({})).toBeUndefined()
    expect(speechRecognition(undefined)).toBeUndefined()
    expect(heardQuestion('  how do i   add a page ')).toBe('How do i add a page')
    expect(heardQuestion('x'.repeat(900))).toHaveLength(500)
    expect(heardQuestion('   ')).toBe('')
  })

  it('remembers “read every answer aloud” on this device only when turned on', async () => {
    const { AUTO_SPEAK_KEY, readAutoSpeak, writeAutoSpeak } = await import('@/lib/editor/destiny-voice')
    const m = new Map<string, string>()
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
    expect(readAutoSpeak(s)).toBe(false)
    writeAutoSpeak(true, s)
    expect(m.get(AUTO_SPEAK_KEY)).toBe('1')
    expect(readAutoSpeak(s)).toBe(true)
    writeAutoSpeak(false, s)
    expect(readAutoSpeak(s)).toBe(false)
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
    expect(readAutoSpeak(broken)).toBe(false)
    expect(() => writeAutoSpeak(true, broken)).not.toThrow()
    expect(readAutoSpeak(null)).toBe(false)
  })
})

describe('studio headers for voice', () => {
  it('lets the studio play her audio from memory and use the mic on its own pages; client sites get neither', async () => {
    const { buildSiteCsp, buildStudioCsp, SITE_PERMISSIONS_POLICY, STUDIO_PERMISSIONS_POLICY } = await import('@/lib/csp')
    expect(buildStudioCsp('n0')).toContain("media-src 'self' blob:")
    expect(buildSiteCsp('n0')).not.toContain('media-src')
    expect(STUDIO_PERMISSIONS_POLICY).toContain('microphone=(self)')
    expect(STUDIO_PERMISSIONS_POLICY).toContain('camera=()')
    expect(SITE_PERMISSIONS_POLICY).toContain('microphone=()')
  })
})
