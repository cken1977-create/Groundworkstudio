import { NextRequest, NextResponse } from 'next/server'
import { clientIp } from '@/lib/esign/server'
import { rateLimited, tooMany } from '@/lib/server/guard'
import { ASSISTANT } from '@/lib/chat/assistant'
import { corsHeaders, preflight } from '@/lib/chat/cors'
import { blocked, cutMessage, sanitizeHistory, type ChatTurn } from '@/lib/chat/guard'
import { fallbackAnswer, publicOnlyLinks, scrubSpanishPaths, scrubVisitorText, shouldUseGroundedReply } from '@/lib/chat/knowledge'
import { coerceReply, resolveChatLocale } from '@/lib/chat/language'
import { completeChat, hasXaiKey, streamChat } from '@/lib/chat/xai'

export const runtime = 'nodejs'
export const maxDuration = 15

export function OPTIONS(req: NextRequest) {
  return preflight(req)
}

function json(req: Request, body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders(req) })
}

export async function POST(req: NextRequest) {
  if (rateLimited(`chat:${clientIp(req.headers) ?? 'unknown'}`, 30, 15 * 60_000)) {
    const res = tooMany()
    corsHeaders(req).forEach((v, k) => res.headers.set(k, v))
    return res
  }

  const raw = await req.json().catch(() => ({}))
  const message = cutMessage(raw.message ?? raw.text)
  if (!message) return json(req, { error: 'Please type a short question.' }, 400)
  const locale = resolveChatLocale({
    message,
    locale: raw.locale,
    page: raw.page,
    referer: req.headers.get('referer'),
  })
  const replyBody = (modelText: string | null, source: 'guard' | 'fallback' | 'xai') => {
    const fb = fallbackAnswer(message, locale)
    const scrubbed = modelText ? scrubVisitorText(modelText) : ''
    const localized = locale === 'es' && scrubbed ? scrubSpanishPaths(scrubbed) : scrubbed
    const text = source === 'guard' ? fb.text : coerceReply(localized, fb.text, locale)
    const usedModel = source === 'xai' && Boolean(localized) && text === localized
    return {
      text,
      links: publicOnlyLinks(fb.links),
      source: usedModel ? 'xai' : source === 'guard' ? 'guard' : 'fallback',
      assistant: ASSISTANT.name,
      locale,
    }
  }
  if (blocked(message)) {
    return json(req, replyBody(null, 'guard'))
  }

  // Kits and "see a demo" must stay on the public no-login map, not a model guess.
  if (shouldUseGroundedReply(message)) {
    return json(req, replyBody(null, 'fallback'))
  }

  const history = sanitizeHistory(raw.history)
  const turns: ChatTurn[] = [...history, { role: 'user', content: message }]
  const stream = raw.stream !== false

  if (stream && hasXaiKey()) {
    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
        try {
          send({ type: 'start', assistant: ASSISTANT.name, locale })
          // A Spanish turn waits for the full reply so an English draft is never shown word by word.
          if (locale === 'es') {
            let modelText: string | null = null
            try {
              modelText = await completeChat(turns, 8000, locale)
            } catch {
              modelText = null
            }
            send({ type: 'done', ...replyBody(modelText, modelText ? 'xai' : 'fallback') })
            return
          }
          let full = ''
          for await (const chunk of streamChat(turns, 8000, locale)) {
            if (chunk.type === 'token') {
              full += chunk.text
              send({ type: 'token', text: chunk.text })
            } else if (chunk.type === 'done') {
              full = chunk.text
            }
          }
          send({ type: 'done', ...replyBody(full.trim() ? full : null, full.trim() ? 'xai' : 'fallback') })
        } catch {
          send({ type: 'done', ...replyBody(null, 'fallback') })
        } finally {
          controller.close()
        }
      },
    })
    return new Response(readable, {
      headers: corsHeaders(req, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }),
    })
  }

  // Non-streaming clients (and a stream failure) still use the model when a key is present.
  if (hasXaiKey()) {
    try {
      const text = await completeChat(turns, 8000, locale)
      if (text?.trim()) return json(req, replyBody(text, 'xai'))
    } catch {
      /* use the grounded fallback below */
    }
  }

  return json(req, replyBody(null, 'fallback'))
}
