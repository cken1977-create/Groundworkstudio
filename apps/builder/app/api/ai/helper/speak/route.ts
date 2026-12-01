import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { checkVoiceSpend, speechChars, voiceUsd, VOICE_MAX_CHARS } from '@yakini/ai'
import { editorAccess, json, NOT_FOUND, readJson, withEditor } from '@/lib/server/editor'
import { clientIp, hashIp, originAllowed, requestOrigin } from '@/lib/server/request'
import { spokenSignatureOk, VOICE_MESSAGES, voiceFor } from '@/lib/server/voice'

/**
 * POST /api/ai/helper/speak (spec 10.6): Destiny reads one of her Help-tab answers aloud.
 *
 * - Off unless her voice is switched on (AI_VOICE_ENABLED=1, a voice dollar cap, and the key).
 * - Only her own words: the text must carry the signature the Help route gave it for this site.
 * - Same people as the Help tab (members and the draft holder), 40 answers an hour per person.
 * - Every answer read is priced by character and checked against voice's own daily dollar cap
 *   (inside the overall AI cap) before anything is spent; an unreadable total refuses (fails closed).
 * - The audio is never stored; each run is logged with its cost only (no words, and no tokens, so
 *   it never counts against the text token cap).
 * - `lang` (en or es, from the Help route's answer) picks the pronunciation and the language of
 *   these messages. Same voice, same model, same price per character and the same cap.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 20

const Body = z.object({
  siteId: z.uuid(),
  text: z.string().min(1).max(800),
  token: z.string().min(16).max(128),
  lang: z.enum(['en', 'es']).optional(),
}).strict()


export async function POST(request: Request): Promise<Response> {
  return withEditor(async (rt) => {
    if (!originAllowed(request.headers, [requestOrigin(request.url)])) return json({ error: 'Forbidden' }, 403)
    const parsed = Body.safeParse(await readJson(request, 4 * 1024))
    if (!parsed.success) return json({ error: VOICE_MESSAGES.en.failed }, 400)
    const { siteId, text, token, lang = 'en' } = parsed.data
    const msg = VOICE_MESSAGES[lang]
    const a = await editorAccess(rt, siteId)
    if (!a) return NOT_FOUND()

    const voice = voiceFor(rt)
    if (!voice) return json({ error: msg.off, voice: false }, 503)
    if (!spokenSignatureOk(rt.ipPepper, siteId, text, token)) return json({ error: msg.failed }, 400)

    const who = a.kind === 'member' ? `voice:u:${a.user.id}` : `voice:ip:${hashIp(clientIp(request.headers), rt.ipPepper)}`
    if (!(await rt.store.hitRateLimit(who, 40, 3600))) return json({ error: msg.busy }, 429)

    const chars = Math.min(speechChars(text, lang), VOICE_MAX_CHARS)
    if (!chars) return json({ error: msg.failed }, 400)
    let today: number
    try { today = await rt.store.voiceUsdToday() } catch { return json({ error: msg.resting }, 429) } // fails closed
    const decision = checkVoiceSpend(today, voiceUsd(chars, voice.spend), voice.spend)
    if (!decision.allowed) return json({ error: msg.resting }, 429)

    const started = Date.now()
    let out
    try {
      out = await voice.speaker.speak(text, { lang })
    } catch (e) {
      Sentry.captureException(e, { tags: { area: 'destiny-voice' } })
      await rt.store.logAiRun({
        tenantId: a.tenantId, siteId, kind: 'voice', model: 'voice', promptVersion: 'voice-1.0',
        inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, outcome: 'error', toolCalls: 0,
      })
      return json({ error: msg.failed }, 502)
    }
    await rt.store.logAiRun({
      tenantId: a.tenantId, siteId, kind: 'voice', model: out.model, promptVersion: 'voice-1.0',
      inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - started, outcome: 'ok', toolCalls: 0,
      usd: Number(voiceUsd(out.chars, voice.spend).toFixed(4)),
    })
    return new Response(new Uint8Array(out.bytes), {
      status: 200,
      headers: { 'content-type': out.mime, 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-length': String(out.bytes.length) },
    })
  })
}
