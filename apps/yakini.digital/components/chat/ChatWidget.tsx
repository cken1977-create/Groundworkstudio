'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ASSISTANT } from '@/lib/chat/assistant'
import { AssistantAvatar } from '@/components/chat/AssistantAvatar'
import { CHAT_CSS } from '@/components/chat/chat-css'
import { LINKS_EN, LINKS_ES, spokenLocale, type ChatLocale } from '@/lib/chat/language'
import { localeFromPath } from '@/lib/i18n/locale'

type Link = { href: string; label: string }
type Msg = { role: 'user' | 'assistant'; text: string; links?: Link[] }

const CHROME = {
  en: {
    role: ASSISTANT.role,
    greeting: ASSISTANT.greeting,
    chips: [
      'How much does it cost?',
      'Show me the food truck example',
      'How do I see my kit?',
      'Are you a real person?',
    ],
    close: 'Close chat',
    talkOn: 'Talking to Destiny',
    talkOff: 'Talk to Destiny',
    hear: 'Hear Destiny',
    hearLabel: 'Hear this reply',
    waiting: 'One moment…',
    speak: 'Speak',
    placeholder: 'Ask Destiny…',
    askLabel: 'Ask Destiny a question',
    send: 'Send',
    follow: 'Want a real person to follow up?',
    name: 'Your name',
    email: 'Email',
    note: 'Anything we should know',
    sendYakini: 'Send to Yakini',
    thanks: 'Thanks — a real person will follow up. No automatic email is sent.',
    saveFail: 'We could not save that. Please use the contact form or try again.',
    quoteNote: 'This is a quote request, not a charge. No automatic email is sent.',
    retry: 'Please try that again, or book a call.',
    unreachable: "I couldn't reach the helper just then. You can book a call or try again.",
    ask: `Ask ${ASSISTANT.name}`,
    chatWith: `Chat with ${ASSISTANT.name}, ${ASSISTANT.role}`,
    links: [LINKS_EN.demo, LINKS_EN.call],
  },
  es: {
    role: 'Asistente virtual de Yakini',
    greeting:
      'Hola — soy Destiny, la asistente virtual de Yakini. Puedo ayudarte con precios, mostrarte un kit en tu marca, o ponerte en contacto con una persona de verdad. ¿En qué te ayudo?',
    chips: [
      '¿Cuánto cuesta?',
      'Muéstrame el ejemplo del food truck',
      '¿Cómo veo mi kit?',
      '¿Eres una persona de verdad?',
    ],
    close: 'Cerrar el chat',
    talkOn: 'Hablando con Destiny',
    talkOff: 'Hablar con Destiny',
    hear: 'Escuchar a Destiny',
    hearLabel: 'Escuchar esta respuesta',
    waiting: 'Un momento…',
    speak: 'Hablar',
    placeholder: 'Pregúntale a Destiny…',
    askLabel: 'Hazle una pregunta a Destiny',
    send: 'Enviar',
    follow: '¿Quieres que una persona de verdad te contacte?',
    name: 'Tu nombre',
    email: 'Correo',
    note: 'Algo que debamos saber',
    sendYakini: 'Enviar a Yakini',
    thanks: 'Gracias — una persona de verdad te contactará. No se envía un correo automático.',
    saveFail: 'No pudimos guardar eso. Usa el contacto o inténtalo de nuevo.',
    quoteNote: 'Esto es una solicitud de cotización, no un cobro. No se envía un correo automático.',
    retry: 'Inténtalo de nuevo, o agenda una llamada.',
    unreachable: 'No pude llegar a la ayuda en este momento. Puedes agendar una llamada o intentar de nuevo.',
    ask: `Pregúntale a ${ASSISTANT.name}`,
    chatWith: `Habla con ${ASSISTANT.name}, asistente virtual de Yakini`,
    links: [LINKS_ES.demo, LINKS_ES.call],
  },
} as const

function greeting(locale: ChatLocale): Msg {
  const ui = CHROME[locale]
  return { role: 'assistant', text: ui.greeting, links: [...ui.links] }
}

export function ChatWidget() {
  const path = usePathname() || '/'
  const locale: ChatLocale = localeFromPath(path) === 'es' ? 'es' : 'en'
  const ui = CHROME[locale]
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Msg[]>(() => [greeting(locale)])
  const [seenLocale, setSeenLocale] = useState(locale)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [talk, setTalk] = useState(false)
  const [tts, setTts] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [leadOpen, setLeadOpen] = useState(false)
  const [lead, setLead] = useState({ name: '', email: '', message: '' })
  const [leadNote, setLeadNote] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  // The live audio analyser drives the avatar's lip-sync; kept in state so render never reads a ref.
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const recRef = useRef<Rec | null>(null)
  const barge = useRef(0)

  useEffect(() => {
    fetch('/api/chat/status')
      .then((r) => r.json())
      .then((s) => setTts(Boolean(s.tts)))
      .catch(() => setTts(false))
  }, [])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  if (locale !== seenLocale) {
    setSeenLocale(locale)
    setMessages([greeting(locale)])
  }

  const stopVoice = () => {
    barge.current += 1
    recRef.current?.abort()
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
    }
    setSpeaking(false)
  }

  const attachAnalyser = (audio: HTMLAudioElement) => {
    try {
      if (!ctxRef.current) ctxRef.current = new AudioContext()
      const ctx = ctxRef.current
      const node = ctx.createAnalyser()
      node.fftSize = 256
      const src = ctx.createMediaElementSource(audio)
      src.connect(node)
      node.connect(ctx.destination)
      setAnalyser(node)
    } catch {
      /* already connected or blocked */
    }
  }

  const playText = async (text: string, answerLocale?: string) => {
    if (!tts || !text) return
    const token = ++barge.current
    stopVoice()
    barge.current = token
    try {
      const res = await fetch('/api/chat/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, locale: spokenLocale(text, answerLocale) }),
      })
      if (!res.ok || token !== barge.current) return
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audioRef.current = audio
      attachAnalyser(audio)
      setSpeaking(true)
      await audio.play()
      await new Promise((resolve) => {
        audio.onended = () => resolve(null)
        audio.onerror = () => resolve(null)
      })
    } catch {
      /* ignore */
    } finally {
      if (token === barge.current) setSpeaking(false)
    }
  }

  const ask = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    stopVoice()
    setInput('')
    setMessages((m) => [...m, { role: 'user', text: question }])
    setBusy(true)
    try {
      const history = messages.slice(-8).map((m) => ({ role: m.role, content: m.text }))
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question, history, stream: true, locale, page: path }),
      })
      const type = res.headers.get('content-type') || ''
      if (type.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        let full = ''
        let links: Link[] | undefined
        let answerLocale: string | undefined
        setMessages((m) => [...m, { role: 'assistant', text: '' }])
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          const parts = buf.split('\n\n')
          buf = parts.pop() || ''
          for (const part of parts) {
            const line = part.split('\n').find((l) => l.startsWith('data:'))
            if (!line) continue
            let data: { type: string; text?: string; links?: Link[]; locale?: string }
            try { data = JSON.parse(line.slice(5).trim()) } catch { continue }
            if (data.type === 'token' && data.text) {
              full += data.text
              const snapshot = full
              const snapLinks = links // each update gets its own copy, so later changes to links don't touch it
              setMessages((m) => {
                const next = m.slice()
                next[next.length - 1] = { role: 'assistant', text: snapshot, links: snapLinks }
                return next
              })
            }
            if (data.type === 'done' && data.text) {
              full = data.text
              links = data.links
              if (data.locale) answerLocale = data.locale
            }
          }
        }
        const finalText = full.trim()
        const finalLinks = links
        setMessages((m) => {
          const next = m.slice()
          next[next.length - 1] = { role: 'assistant', text: finalText, links: finalLinks }
          return next
        })
        if (talk && finalText) {
          await playText(finalText, answerLocale)
          if (talk) listen()
        }
      } else {
        const data = await res.json()
        const reply: Msg = { role: 'assistant', text: data.text || ui.retry, links: data.links }
        setMessages((m) => [...m, reply])
        if (talk && reply.text) {
          await playText(reply.text, data.locale)
          if (talk) listen()
        }
      }
    } catch {
      const call = locale === 'es' ? LINKS_ES.call : LINKS_EN.call
      setMessages((m) => [...m, { role: 'assistant', text: ui.unreachable, links: [call] }])
    } finally {
      setBusy(false)
    }
  }

  const listen = () => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!SR) return
    stopVoice()
    const rec = new SR()
    rec.lang = locale === 'es' ? 'es-MX' : 'en-US'
    rec.interimResults = true
    rec.continuous = false
    recRef.current = rec
    rec.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
      text = text.trim()
      setInput(text)
      if (e.results[e.results.length - 1].isFinal) ask(text)
    }
    rec.start()
  }

  const send = (e: FormEvent) => {
    e.preventDefault()
    ask(input)
  }

  const submitLead = async (e: FormEvent) => {
    e.preventDefault()
    setLeadNote('')
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: lead.name,
          email: lead.email,
          service: 'Chat with Destiny',
          message: lead.message || 'Follow up from the site chat.',
          source: 'chat',
        }),
      })
      if (!res.ok) throw new Error('fail')
      setLeadNote(ui.thanks)
      setLead({ name: '', email: '', message: '' })
    } catch {
      setLeadNote(ui.saveFail)
    }
  }

  return (
    <>
      <style>{CHAT_CSS}</style>
      {open ? (
        <section className="yk-chat-panel" role="dialog" aria-label={`${ASSISTANT.name}, ${ui.role}`} data-lang={locale}>
          <header className="yk-chat-head">
            <AssistantAvatar size={64} speaking={speaking} analyser={analyser} />
            <div>
              <h2>{ASSISTANT.name}</h2>
              <p>{ui.role}</p>
            </div>
            <button type="button" className="yk-chat-x" aria-label={ui.close} onClick={() => { setOpen(false); stopVoice() }}>✕</button>
            <button
              type="button"
              className="yk-chat-talk"
              aria-pressed={talk}
              aria-label={talk ? ui.talkOn : ui.talkOff}
              onClick={() => { setTalk((v) => !v); stopVoice() }}
            >
              {talk ? ui.talkOn : ui.talkOff}
            </button>
          </header>
          <div className="yk-chat-log" ref={logRef}>
            {messages.map((m, i) => (
              <div key={i} className={`yk-chat-msg ${m.role}`}>
                <div>{m.text}</div>
                {m.role === 'assistant' ? (
                  <div className="yk-chat-links">
                    <button type="button" className="yk-chat-hear" disabled={!tts || !m.text} onClick={() => playText(m.text, locale)} aria-label={ui.hearLabel}>
                      {ui.hear}
                    </button>
                    {m.links?.map((l) => {
                      const external = /^https?:/i.test(l.href)
                      return (
                        <a
                          key={l.href}
                          href={l.href}
                          className="yk-chat-link"
                          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        >
                          {l.label}
                        </a>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            ))}
            {busy ? <div className="yk-chat-msg assistant">{ui.waiting}</div> : null}
          </div>
          <div className="yk-chat-chips">
            {ui.chips.map((c) => (
              <button key={c} type="button" onClick={() => ask(c)}>{c}</button>
            ))}
          </div>
          <form className="yk-chat-form" onSubmit={send}>
            <button type="button" aria-label={ui.speak} onClick={listen}>🎙</button>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={ui.placeholder} aria-label={ui.askLabel} maxLength={500} />
            <button type="submit" disabled={busy}>{ui.send}</button>
          </form>
          <div className="yk-chat-lead">
            <button type="button" onClick={() => setLeadOpen((v) => !v)} style={{ background: 'transparent', color: '#C6F432', border: 0, padding: 0, cursor: 'pointer' }}>
              {ui.follow}
            </button>
            {leadOpen ? (
              <form onSubmit={submitLead}>
                <input required placeholder={ui.name} value={lead.name} onChange={(e) => setLead({ ...lead, name: e.target.value })} />
                <input required type="email" placeholder={ui.email} value={lead.email} onChange={(e) => setLead({ ...lead, email: e.target.value })} />
                <input placeholder={ui.note} value={lead.message} onChange={(e) => setLead({ ...lead, message: e.target.value })} />
                <button type="submit">{ui.sendYakini}</button>
                {leadNote ? <p>{leadNote}</p> : <p>{ui.quoteNote}</p>}
              </form>
            ) : null}
          </div>
        </section>
      ) : (
        <button type="button" className="yk-chat-launch" onClick={() => setOpen(true)} aria-label={ui.chatWith} data-lang={locale}>
          <AssistantAvatar size={48} />
          <span className="yk-chat-launch-txt">
            <b>{ui.ask}</b>
            <span>{ui.role}</span>
          </span>
        </button>
      )}
    </>
  )
}

type Rec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: { length: number; [i: number]: { 0: { transcript: string }; isFinal?: boolean } } }) => void) | null
  start: () => void
  abort: () => void
}
