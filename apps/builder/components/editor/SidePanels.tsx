'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { kitDefinition } from '@yakini/kits'
import { heardQuestion, helpStrings, speechLang, speechRecognition, writeStudioLang, type SpeechRec, type StudioLang } from '@/lib/editor/destiny-voice'
import { SECTION_LABELS } from '@/lib/editor/fields'
import { panel, useEditor } from './context'
import { useDestinyVoice, useStudioLang } from './useDestinyVoice'

/** The Kit tab (spec 10.2): what this kit includes, and the walkable kit preview on the demo. */
export function KitPanel() {
  const { doc } = useEditor()
  const kit = kitDefinition(doc.kitId)
  if (!kit) return null
  return (
    <div className="space-y-4 p-5">
      <h2 className={panel.h2}>Your {kit.name.toLowerCase()} kit</h2>
      <p className="text-paper/85">These pages and sections come with your kit. Add any of them from the Pages and Edit tabs.</p>
      <div>
        <h3 className="text-sm font-semibold">Pages</h3>
        <ul className="mt-1 list-disc pl-5 text-paper/85">{kit.pageTemplates.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
      </div>
      <div>
        <h3 className="text-sm font-semibold">Sections</h3>
        <p className="mt-1 text-paper/85">{kit.allowedSections.filter((t) => t !== 'header' && t !== 'footer').map((t) => SECTION_LABELS[t]).join(', ')}.</p>
      </div>
      <a href="https://yakini.digital/demo" target="_blank" rel="noopener" className={panel.btn}>Walk through the kit</a>
    </div>
  )
}

/**
 * The Help tab (spec 10.6): Destiny answers questions about the editor in a few sentences and
 * points to the tutorial step. She can't change the site: change requests go to the Chat tab,
 * filled in. Prices get the one fixed line.
 *
 * Voice (spec 10.4, 10.6): the mic uses the browser's own speech-to-text when it has one. When her
 * voice is switched on, each answer has a Listen button, and an answer to a spoken question is read
 * aloud by itself (or every answer, if the person turns that on). When it's off, nothing about voice
 * shows except the mic.
 *
 * Bilingual (English and Spanish): the tab's words, the mic and the starting language follow the
 * studio language (the English / Español switch here, else the browser's language). Destiny answers
 * in the language each question was asked in, so she switches when the person does, and reads each
 * answer aloud in its own language.
 */
type Turn = { role: 'user' | 'assistant'; content: string; speakToken?: string; lang?: StudioLang }

export function HelpPanel({ onAskChat, onStartTour }: { onAskChat: (q: string) => void; onStartTour: () => void }) {
  const { siteId } = useEditor()
  const [turns, setTurns] = useState<Turn[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const rec = useRef<SpeechRec | null>(null)
  const lang = useStudioLang()
  const w = helpStrings(lang)
  const voice = useDestinyVoice(siteId, lang)
  const Speech = useSyncExternalStore(noSubscribe, () => speechRecognition(window), () => undefined)
  const voiceOn = turns.some((t) => t.speakToken)

  useEffect(() => () => rec.current?.stop(), [])

  const ask = async (question: string, spoken = false) => {
    const text = question.trim()
    if (!text || busy) return
    voice.stop()
    if (spoken || voice.autoSpeak) voice.prime()
    const at = turns.length + 1
    setTurns((t) => [...t, { role: 'user', content: text }]); setQ(''); setBusy(true)
    try {
      const res = await fetch('/api/ai/helper', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ siteId, question: text, lang, history: turns.slice(-6).map(({ role, content }) => ({ role, content })) }) })
      const out = await res.json().catch(() => ({})) as { answer?: string; chatPrefill?: string; error?: string; speakToken?: string; lang?: string }
      const answer = out.answer ?? out.error ?? w.noAnswer
      const speakToken = out.answer && out.speakToken ? out.speakToken : undefined
      const answerLang: StudioLang = out.lang === 'es' || out.lang === 'en' ? out.lang : lang
      setTurns((t) => [...t, { role: 'assistant', content: answer, speakToken, lang: answerLang }])
      if (out.chatPrefill) onAskChat(out.chatPrefill)
      else if (speakToken && (spoken || voice.autoSpeak)) void voice.play(at, answer, speakToken, answerLang)
    } catch {
      setTurns((t) => [...t, { role: 'assistant', content: w.offline, lang }])
    } finally { setBusy(false) }
  }

  const listen = () => {
    if (!Speech || busy) return
    if (listening) { rec.current?.stop(); return }
    voice.stop(); voice.prime()
    const r = new Speech()
    r.lang = speechLang(lang); r.interimResults = false; r.maxAlternatives = 1
    r.onresult = (e) => { const heard = heardQuestion(e.results[0]?.[0]?.transcript ?? ''); if (heard) void ask(heard, true) }
    r.onend = () => { setListening(false); rec.current = null }
    r.onerror = () => { setListening(false); rec.current = null }
    rec.current = r
    setListening(true)
    try { r.start() } catch { setListening(false); rec.current = null }
  }

  return (
    <div className="space-y-4 p-5" lang={lang}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={panel.h2}>{w.title}</h2>
        <div role="group" aria-label={w.languageLabel} className="flex rounded-full border border-paper/20 p-0.5 text-sm">
          {(['en', 'es'] as const).map((l) => (
            <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => writeStudioLang(l)}
              className={`min-h-11 rounded-full px-3 ${lang === l ? 'bg-paper/15 font-semibold text-paper' : 'text-paper/80'}`}>
              {l === 'en' ? 'English' : 'Español'}
            </button>
          ))}
        </div>
      </div>
      <p className="text-paper/85">{w.intro}{Speech ? w.introVoice : ''}.</p>
      <div className="space-y-2" aria-live="polite">
        {turns.map((t, i) => t.role === 'user'
          ? <p key={i} className="ml-8 rounded-2xl bg-paper/10 px-4 py-2">{t.content}</p>
          : (
            <div key={i} className="mr-8 rounded-2xl border border-paper/15 px-4 py-2" lang={t.lang ?? lang}>
              <p>{t.content}</p>
              {t.speakToken && (
                <button type="button" className={`${panel.btn} mt-2 min-h-11 px-3`} lang={lang} onClick={() => void voice.play(i, t.content, t.speakToken!, t.lang ?? lang)}
                  aria-pressed={voice.playing === i} disabled={voice.loading !== null && voice.loading !== i}>
                  {voice.playing === i
                    ? <><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>{w.stop}</>
                    : voice.loading === i
                      ? <>{w.gettingVoice}</>
                      : <><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>{w.listen}</>}
                </button>
              )}
            </div>
          ))}
        {busy && <p className="text-paper/80">{w.typing}</p>}
        {listening && <p className="text-paper/80">{w.listening}</p>}
        {voice.error && <p className={panel.error} role="status">{voice.error}</p>}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(q) }}>
        <label htmlFor="help-q" className="sr-only">{w.questionLabel}</label>
        <input id="help-q" className={`${panel.input} mt-0 min-w-0`} maxLength={500} value={q} onChange={(e) => setQ(e.target.value)} placeholder={w.placeholder} />
        {Speech && (
          <button type="button" className={`${panel.icon} shrink-0`} onClick={listen} disabled={busy} aria-label={listening ? w.stopListening : w.askOutLoud} aria-pressed={listening}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          </button>
        )}
        <button type="submit" className={`${panel.primary} shrink-0`} disabled={busy || !q.trim()}>{w.ask}</button>
      </form>
      {voiceOn && (
        <label className="flex min-h-11 items-center gap-3 text-sm text-paper/85">
          <input type="checkbox" className="h-5 w-5 accent-[#C9A14A]" checked={voice.autoSpeak} onChange={(e) => { voice.setAutoSpeak(e.target.checked); if (!e.target.checked) voice.stop() }} />
          {w.readAloud}
        </label>
      )}
      <div className="flex flex-wrap gap-2 border-t border-paper/10 pt-4">
        <button type="button" className={panel.btn} onClick={onStartTour}>{w.startTour}</button>
        <a href={`/sites/${siteId}/tutorial`} className={panel.btn}>{w.writtenTutorial}</a>
      </div>
    </div>
  )
}

const noSubscribe = () => () => {}
