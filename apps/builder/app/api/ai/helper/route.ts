import { z } from 'zod'
import {
  checkHelperAnswer, HELPER_LINES, HELPER_MAX_QUESTION, HELPER_MAX_TOKENS, HELPER_PROMPT_VERSION, HELPER_REPLIES,
  HELPER_TEMPERATURE, HELPER_TIMEOUT_MS, helperShortcut, helperSystemPrompt, injectionHits, isChangeHandoff, replyLanguage,
} from '@yakini/ai'
import { editorAccess, json, NOT_FOUND, readJson, withEditor } from '@/lib/server/editor'
import { clientIp, hashIp, originAllowed, requestOrigin } from '@/lib/server/request'
import { signSpoken, voiceFor } from '@/lib/server/voice'

/**
 * POST /api/ai/helper (spec 10.6, 18): Destiny in the Help tab. Text answers about using the
 * editor; prices get the one fixed line; change requests are handed to the Chat tab. Every model
 * answer is checked (no stack names, no other prices, no "log in to see the demo"); a failing one is
 * replaced with a safe answer. Members and the draft holder; 30 questions an hour per person.
 * When Destiny's voice is switched on, each answer carries `speakToken` so the Help tab can have it
 * read aloud (POST /api/ai/helper/speak only reads words this route signed).
 *
 * Bilingual (English and Spanish): `lang` is the person's studio language. She answers in the
 * language of the question itself, falling back to `lang` when it can't be told, so she switches
 * when they switch. When `lang` is sent, the reply says which language the answer is in (`lang`), for the voice.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const Body = z.object({
  siteId: z.uuid(),
  question: z.string().min(1).max(HELPER_MAX_QUESTION),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(800) }).strict()).max(6).optional(),
  lang: z.enum(['en', 'es']).optional(),
}).strict()

export async function POST(request: Request): Promise<Response> {
  return withEditor(async (rt) => {
    if (!originAllowed(request.headers, [requestOrigin(request.url)])) return json({ error: 'Forbidden' }, 403)
    const parsed = Body.safeParse(await readJson(request, 8 * 1024))
    if (!parsed.success) return json({ error: 'Ask me a question in up to 500 characters. / Hazme una pregunta de hasta 500 caracteres.' }, 400)
    const { siteId, history = [] } = parsed.data
    const question = parsed.data.question.replace(/\s+/g, ' ').trim()
    const lang = replyLanguage(question, parsed.data.lang ?? 'en')
    const said = HELPER_REPLIES[lang]
    const a = await editorAccess(rt, siteId)
    if (!a) return NOT_FOUND()
    const voiceOn = voiceFor(rt) !== null
    // Callers that send their studio language get the answer's language back (for the voice).
    const tag = (body: { answer: string; chatPrefill?: string }) => (parsed.data.lang ? { ...body, lang } : body)
    const reply = (body: { answer: string; chatPrefill?: string }) =>
      json(voiceOn ? { ...tag(body), speakToken: signSpoken(rt.ipPepper, siteId, body.answer) } : tag(body))

    const who = a.kind === 'member' ? `helper:u:${a.user.id}` : `helper:ip:${hashIp(clientIp(request.headers), rt.ipPepper)}`
    if (!(await rt.store.hitRateLimit(who, 30, 3600))) return reply({ answer: said.busy })

    const quick = helperShortcut(question, lang)
    if (quick) return reply(quick)
    if (injectionHits(question).length) return reply({ answer: said.fallback })

    const started = Date.now()
    let res
    try {
      res = await rt.chat({
        messages: [
          { role: 'system', content: helperSystemPrompt(lang) },
          ...history.map((h) => ({ role: h.role, content: h.content })),
          { role: 'user', content: question },
        ],
        temperature: HELPER_TEMPERATURE, maxTokens: HELPER_MAX_TOKENS, timeoutMs: HELPER_TIMEOUT_MS,
      })
    } catch {
      return reply({ answer: said.failed })
    }
    if ('skipped' in res) return reply({ answer: said.resting })

    const checked = checkHelperAnswer(res.content ?? '')
    await rt.store.logAiRun({
      tenantId: a.tenantId, siteId, kind: 'helper', model: res.model, promptVersion: HELPER_PROMPT_VERSION,
      inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens, latencyMs: Date.now() - started,
      outcome: checked.ok ? 'ok' : 'invalid', toolCalls: 0,
    })
    if (!checked.ok) return reply({ answer: said.fallback })
    if (isChangeHandoff(checked.text)) return reply({ answer: HELPER_LINES[lang].handoff, chatPrefill: question })
    return reply({ answer: checked.text })
  })
}
