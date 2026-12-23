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

function browserSttAvailable(): boolean {
  return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
}

function limitMessage(repeat: boolean): string {
  if (!browserSttAvailable()) {
    return "Today's voice input allowance is used up. It resets at midnight UTC, or open StudyBuddy in Chrome or Edge to keep talking."
  }
  return (
    "Today's voice input allowance is used up. Using your browser's speech recognition for now." +
    (repeat ? ' Please say that again.' : '')
  )
}

export function useSpeechRecognition(): SpeechRecognitionHook {
  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)
  // null = still checking, true = use Whisper, false = use browser STT
  const [hasOpenAI, setHasOpenAI] = useState<boolean | null>(null)
  // Set once today's Whisper allowance is used up
  const [limited, setLimited] = useState(false)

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
      setError('Add OPENAI_API_KEY to .env.local for voice support (or use Chrome/Edge for browser STT).')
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
                if (res.status === 429 && (body as { error?: string }).error === 'speech_limit_reached') {
                  setLimited(true)
                  throw new Error(limitMessage(true))
                }
                throw new Error((body as { error?: string }).error ?? `Transcription failed: ${res.status}`)
              }
              const { text, limitReached } = (await res.json()) as {
                text: string
                limitReached?: boolean
              }
              if (limitReached) {
                setLimited(true)
                setError(limitMessage(false))
              }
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
  const useWhisper = hasOpenAI === true && !limited

  const startLimited = useCallback(() => {
    if (browserSttAvailable()) return startBrowser()
    // Clear first: setting the same text again would not re-show a dismissed banner
    setError(null)
    setTimeout(() => setError(limitMessage(false)), 0)
  }, [startBrowser])

  return {
    start: useWhisper ? startWhisper : limited ? startLimited : startBrowser,
    stop: useWhisper ? stopWhisper : stopBrowser,
    isListening,
    interimTranscript,
    error,
    isSupported,
  }
}
