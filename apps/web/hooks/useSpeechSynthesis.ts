'use client'

import { useRef, useState, useCallback, useEffect, type MutableRefObject } from 'react'

export interface SpeechSynthesisHook {
  speak: (text: string, onStart?: () => void, onEnd?: () => void) => void
  cancel: () => void
  isSpeaking: boolean
  error: string | null
  analyserRef: MutableRefObject<AnalyserNode | null>
  isSupported: boolean
}

export function useSpeechSynthesis(): SpeechSynthesisHook {
  const isSupported = typeof window !== 'undefined'

  const [isSpeaking, setIsSpeaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasOpenAI, setHasOpenAI] = useState<boolean | null>(null)
  // Set once today's allowance for the OpenAI voice is used up
  const [limited, setLimited] = useState(false)

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then(({ hasOpenAI: v }: { hasOpenAI: boolean }) => setHasOpenAI(v))
      .catch(() => setHasOpenAI(false))
  }, [])

  // Shared analyserRef — populated only when using OpenAI TTS + Web Audio
  const analyserRef = useRef<AnalyserNode | null>(null)

  // ── OpenAI TTS + Web Audio ────────────────────────────────────────────────

  const audioCtxRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<AudioBufferSourceNode | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const cancelOpenAI = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    try { sourceRef.current?.stop() } catch {}
    sourceRef.current = null
    analyserRef.current = null
    setIsSpeaking(false)
  }, [])

  const speakOpenAI = useCallback(
    (
      text: string,
      onStart: (() => void) | undefined,
      onEnd: (() => void) | undefined,
      onLimited: () => void,
    ) => {
      cancelOpenAI()
      setError(null)

      void (async () => {
        try {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioContext()
          }
          const audioCtx = audioCtxRef.current
          if (audioCtx.state === 'suspended') await audioCtx.resume()

          const { signal } = (abortRef.current = new AbortController())
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
            signal,
          })

          if (!res.ok) {
            const body = await res.json().catch(() => ({}))
            if (signal.aborted) return
            if (res.status === 429 && (body as { error?: string }).error === 'speech_limit_reached') {
              onLimited()
              return
            }
            throw new Error((body as { error?: string }).error ?? `TTS failed: ${res.status}`)
          }

          const audioBuffer = await audioCtx.decodeAudioData(await res.arrayBuffer())

          const analyser = audioCtx.createAnalyser()
          analyser.fftSize = 256
          analyserRef.current = analyser

          const source = audioCtx.createBufferSource()
          source.buffer = audioBuffer
          source.connect(analyser)
          analyser.connect(audioCtx.destination)
          sourceRef.current = source

          source.onended = () => {
            analyserRef.current = null
            sourceRef.current = null
            setIsSpeaking(false)
            onEnd?.()
          }

          setIsSpeaking(true)
          onStart?.()
          source.start()
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return
          setError(err instanceof Error ? err.message : 'TTS error')
          analyserRef.current = null
          sourceRef.current = null
          setIsSpeaking(false)
          onEnd?.()
        }
      })()
    },
    [cancelOpenAI],
  )

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      try { sourceRef.current?.stop() } catch {}
      void audioCtxRef.current?.close()
    }
  }, [])

  // ── Browser speechSynthesis (fallback) ───────────────────────────────────

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])

  useEffect(() => {
    if (!isSupported || !('speechSynthesis' in window)) return
    const load = () => setVoices(window.speechSynthesis.getVoices())
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [isSupported])

  const cancelBrowser = useCallback(() => {
    if (!isSupported || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    utteranceRef.current = null
    setIsSpeaking(false)
  }, [isSupported])

  const speakBrowser = useCallback(
    (text: string, onStart?: () => void, onEnd?: () => void) => {
      if (!isSupported || !('speechSynthesis' in window)) {
        onEnd?.() // otherwise the call waits forever for a voice that never starts
        return
      }
      window.speechSynthesis.cancel()
      setError(null)

      const utterance = new SpeechSynthesisUtterance(text)
      utteranceRef.current = utterance

      // Prefer local English voice for lower latency
      const english = voices.filter((v) => v.lang.startsWith('en'))
      const voice =
        english.find((v) => v.localService && v.lang === 'en-US') ??
        english.find((v) => v.localService) ??
        english.find((v) => v.lang === 'en-US') ??
        english[0] ??
        null
      if (voice) utterance.voice = voice

      utterance.onstart = () => { setIsSpeaking(true); onStart?.() }
      utterance.onend = () => { setIsSpeaking(false); utteranceRef.current = null; onEnd?.() }
      utterance.onerror = () => { setIsSpeaking(false); utteranceRef.current = null; onEnd?.() }

      window.speechSynthesis.speak(utterance)
    },
    [isSupported, voices],
  )

  useEffect(() => {
    return () => {
      if (isSupported && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [isSupported])

  // Route to appropriate implementation
  const useOpenAI = hasOpenAI === true && !limited

  // The reply that hits the allowance is still spoken, by the browser's own voice
  const speakWithFallback = useCallback(
    (text: string, onStart?: () => void, onEnd?: () => void) =>
      speakOpenAI(text, onStart, onEnd, () => {
        setLimited(true)
        speakBrowser(text, onStart, onEnd)
        setError("Today's natural voice allowance is used up. Using your browser's voice for now.")
      }),
    [speakOpenAI, speakBrowser],
  )

  return {
    speak: useOpenAI ? speakWithFallback : speakBrowser,
    cancel: useOpenAI ? cancelOpenAI : cancelBrowser,
    isSpeaking,
    error,
    analyserRef,
    isSupported,
  }
}
