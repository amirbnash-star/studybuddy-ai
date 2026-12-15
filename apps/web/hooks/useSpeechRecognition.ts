'use client'

import { useRef, useState, useCallback, useEffect } from 'react'
import type {
  SpeechRecognitionCtor,
  SpeechRecognitionInstance,
  SpeechRecognitionResultEvent,
  SpeechRecognitionErrorEvent,
} from '@/types/speech'

export interface SpeechRecognitionHook {
  start: () => void
  stop: () => Promise<string>
  isListening: boolean
  interimTranscript: string
  error: string | null
  isSupported: boolean
}

export function useSpeechRecognition(): SpeechRecognitionHook {
  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)
  // null = still checking, true = use Whisper, false = use browser STT
  const [hasOpenAI, setHasOpenAI] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then(({ hasOpenAI: v }: { hasOpenAI: boolean }) => setHasOpenAI(v))
      .catch(() => setHasOpenAI(false))
  }, [])

  // ── Browser SpeechRecognition (fallback) ──────────────────────────────────

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const browserResolveRef = useRef<((t: string) => void) | null>(null)
  const accumulatedRef = useRef('')

  const startBrowser = useCallback(() => {
    const w = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor
      webkitSpeechRecognition?: SpeechRecognitionCtor
    }
    const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Rec) {
      // Shown to students, so no setup jargon. Operators: set OPENAI_API_KEY for Whisper STT.
      setError('Voice input is not available in this browser. Type your message in the chat box instead, or use Chrome or Edge.')
      return
    }

    setError(null)
    setInterimTranscript('')
    accumulatedRef.current = ''

    const rec = new Rec()
    rec.continuous = false
    rec.interimResults = true
    rec.lang = 'en-US'
    recognitionRef.current = rec

    rec.onstart = () => setIsListening(true)

    rec.onresult = (event: SpeechRecognitionResultEvent) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i]
        if (r.isFinal) accumulatedRef.current += r[0].transcript
        else interim += r[0].transcript
      }
      setInterimTranscript(interim)
    }

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      setError(
        event.error === 'not-allowed'
          ? 'Microphone access denied.'
          : `Speech error: ${event.error}`,
      )
      setIsListening(false)
      setInterimTranscript('')
      browserResolveRef.current?.(accumulatedRef.current)
      browserResolveRef.current = null
    }

    rec.onend = () => {
      setIsListening(false)
      setInterimTranscript('')
      browserResolveRef.current?.(accumulatedRef.current)
      browserResolveRef.current = null
      recognitionRef.current = null
    }

    rec.start()
  }, [])

  const stopBrowser = useCallback((): Promise<string> => {
    return new Promise((resolve) => {
      if (!recognitionRef.current) { resolve(accumulatedRef.current); return }
      browserResolveRef.current = resolve
      recognitionRef.current.stop()
    })
  }, [])

  // ── MediaRecorder + Whisper (primary when OpenAI key is set) ─────────────

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const whisperResolveRef = useRef<((t: string) => void) | null>(null)
  const mimeTypeRef = useRef('audio/webm')

  const startWhisper = useCallback(() => {
    setError(null)
    chunksRef.current = []

    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
        streamRef.current = stream

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : ''
        mimeTypeRef.current = mimeType || 'audio/webm'

        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
        mediaRecorderRef.current = recorder

        recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }

        recorder.onstop = () => {
          streamRef.current?.getTracks().forEach((t) => t.stop())
          streamRef.current = null

          const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current })
          chunksRef.current = []

          if (blob.size === 0) { whisperResolveRef.current?.(''); whisperResolveRef.current = null; return }

          void (async () => {
            try {
              const ext = mimeTypeRef.current.includes('mp4') ? 'mp4'
                : mimeTypeRef.current.includes('ogg') ? 'ogg' : 'webm'
              const formData = new FormData()
              formData.append('audio', blob, `recording.${ext}`)

              const res = await fetch('/api/transcribe', { method: 'POST', body: formData })
              if (!res.ok) {
                const body = await res.json().catch(() => ({}))
                throw new Error((body as { error?: string }).error ?? `Transcription failed: ${res.status}`)
              }
              const { text } = (await res.json()) as { text: string }
              whisperResolveRef.current?.(text ?? '')
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Transcription error')
              whisperResolveRef.current?.('')
            } finally {
              whisperResolveRef.current = null
            }
          })()
        }

        recorder.start()
        setIsListening(true)
      } catch (err) {
        setError(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone access denied.'
            : 'Could not access microphone.',
        )
      }
    })()
  }, [])

  const stopWhisper = useCallback((): Promise<string> => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        resolve(''); return
      }
      whisperResolveRef.current = resolve
      mediaRecorderRef.current.stop()
      mediaRecorderRef.current = null
      setIsListening(false)
    })
  }, [])

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort()
      mediaRecorderRef.current?.stop()
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const isSupported =
    typeof window !== 'undefined' &&
    (typeof MediaRecorder !== 'undefined' ||
      'SpeechRecognition' in window ||
      'webkitSpeechRecognition' in window)

  // Use Whisper only when OpenAI is confirmed available; default to browser STT
  const useWhisper = hasOpenAI === true

  return {
    start: useWhisper ? startWhisper : startBrowser,
    stop: useWhisper ? stopWhisper : stopBrowser,
    isListening,
    interimTranscript,
    error,
    isSupported,
  }
}
