'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { readAutoSpeak, subscribeAutoSpeak, VOICE_OFFLINE, VOICE_TRY_AGAIN, writeAutoSpeak } from '@/lib/editor/destiny-voice'

/**
 * Plays Destiny's Help answers aloud (spec 10.6). Each answer is fetched once and kept for this
 * visit, so playing it again costs nothing. One answer plays at a time; tapping it again stops it.
 * If the browser blocks sound that didn't follow a tap, the Listen button is still there.
 */
export function useDestinyVoice(siteId: string) {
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

  const play = useCallback(async (i: number, text: string, token: string) => {
    if (playing === i) { stop(); return }
    stop(); setError(null)
    const a = prime()
    if (!a) return
    let url = cache.current.get(token)
    if (!url) {
      setLoading(i)
      try {
        const res = await fetch('/api/ai/helper/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ siteId, text, token }) })
        if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio/')) {
          const out = await res.json().catch(() => ({})) as { error?: string }
          setError(out.error ?? VOICE_TRY_AGAIN)
          return
        }
        url = URL.createObjectURL(await res.blob())
        cache.current.set(token, url)
      } catch {
        setError(VOICE_OFFLINE)
        return
      } finally { setLoading(null) }
    }
    a.src = url
    a.onended = () => setPlaying((p) => (p === i ? null : p))
    a.onerror = () => { setPlaying(null); setError(VOICE_TRY_AGAIN) }
    try { await a.play(); setPlaying(i) } catch { setPlaying(null) }
  }, [playing, prime, siteId, stop])

  return { play, stop, prime, playing, loading, error, autoSpeak, setAutoSpeak: writeAutoSpeak }
}
