'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { helpStrings, readAutoSpeak, readStudioLang, subscribeAutoSpeak, subscribeStudioLang, writeAutoSpeak, type StudioLang } from '@/lib/editor/destiny-voice'

/**
 * Plays Destiny's Help answers aloud (spec 10.6). Each answer is fetched once and kept for this
 * visit, so playing it again costs nothing. One answer plays at a time; tapping it again stops it.
 * If the browser blocks sound that didn't follow a tap, the Listen button is still there.
 * Each answer is read in the language it was written in (English or Spanish); `lang` is the
 * studio language, used for the messages shown when audio can't play.
 */
export function useDestinyVoice(siteId: string, lang: StudioLang = 'en') {
  const audio = useRef<HTMLAudioElement | null>(null)
  const cache = useRef(new Map<string, string>())
  const [playing, setPlaying] = useState<number | null>(null)
  const [loading, setLoading] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const autoSpeak = useSyncExternalStore(subscribeAutoSpeak, () => readAutoSpeak(), () => false)

  useEffect(() => {
    const urls = cache.current
    return () => {
      audio.current?.pause()
      for (const u of urls.values()) URL.revokeObjectURL(u)
      urls.clear()
    }
  }, [])

  /** Make the player during a tap, so phones let it play when the answer arrives a moment later. */
  const prime = useCallback(() => {
    if (!audio.current && typeof Audio !== 'undefined') { audio.current = new Audio(); audio.current.preload = 'auto' }
    return audio.current
  }, [])

  const stop = useCallback(() => {
    const a = audio.current
    if (a) { a.pause(); a.removeAttribute('src'); a.load() }
    setPlaying(null)
  }, [])

  const play = useCallback(async (i: number, text: string, token: string, answerLang: StudioLang = lang) => {
    if (playing === i) { stop(); return }
    stop(); setError(null)
    const a = prime()
    if (!a) return
    let url = cache.current.get(token)
    if (!url) {
      setLoading(i)
      try {
        const res = await fetch('/api/ai/helper/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ siteId, text, token, lang: answerLang }) })
        if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio/')) {
          const out = await res.json().catch(() => ({})) as { error?: string }
          setError(out.error ?? helpStrings(answerLang).voiceTryAgain)
          return
        }
        url = URL.createObjectURL(await res.blob())
        cache.current.set(token, url)
      } catch {
        setError(helpStrings(answerLang).voiceOffline)
        return
      } finally { setLoading(null) }
    }
    a.src = url
    a.onended = () => setPlaying((p) => (p === i ? null : p))
    a.onerror = () => { setPlaying(null); setError(helpStrings(answerLang).voiceTryAgain) }
    try { await a.play(); setPlaying(i) } catch { setPlaying(null) }
  }, [lang, playing, prime, siteId, stop])

  return { play, stop, prime, playing, loading, error, autoSpeak, setAutoSpeak: writeAutoSpeak }
}

/** The studio language on this device (the person's pick, else the browser's), kept in sync. */
export function useStudioLang(): StudioLang {
  return useSyncExternalStore(subscribeStudioLang, () => readStudioLang(), () => 'en')
}
