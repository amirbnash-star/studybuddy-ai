'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { z } from 'zod'
import AvatarTile from '@/components/AvatarTile'
import UserVideoTile from '@/components/UserVideoTile'
import ChatPanel from '@/components/ChatPanel'
import ControlBar from '@/components/ControlBar'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { useSpeechSynthesis } from '@/hooks/useSpeechSynthesis'
import type { CallState, Message } from '@/lib/types'

const LimitSchema = z.object({
  error: z.literal('hosted_limit_reached'),
  limit: z.number(),
  resetsAt: z.string(),
  canUpgrade: z.boolean().optional(),
})

const CheckoutSchema = z.object({ url: z.string().url() })

export default function CallPage() {
  const router = useRouter()

  // Defer browser API checks until after hydration
  const [mounted, setMounted] = useState(false)
  const [vivaMode, setVivaMode] = useState(false)
  useEffect(() => {
    setMounted(true)
    setVivaMode(new URLSearchParams(window.location.search).get('mode') === 'viva')
  }, [])

  // Stop screen capture if the component unmounts
  useEffect(() => {
    return () => {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const [callState, setCallState] = useState<CallState>('idle')
  const [messages, setMessages] = useState<Message[]>([])
  const [streamingText, setStreamingText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [screenSharing, setScreenSharing] = useState(false)
  const [hostedRemaining, setHostedRemaining] = useState<number | null>(null)
  const [limitNotice, setLimitNotice] = useState<string | null>(null)
  const [canUpgrade, setCanUpgrade] = useState(false)
  const [upgrading, setUpgrading] = useState(false)

  const llmAbortRef = useRef<AbortController | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const screenVideoRef = useRef<HTMLVideoElement | null>(null)

  const {
    start: startRecognition,
    stop: stopRecognition,
    isListening,
    error: sttError,
    isSupported: sttSupported,
  } = useSpeechRecognition()

  const {
    speak,
    cancel: cancelSpeech,
    isSpeaking,
    analyserRef,
    error: ttsError,
    isSupported: ttsSupported,
  } = useSpeechSynthesis()

  // Propagate STT / TTS errors into the error banner
  useEffect(() => {
    if (sttError) setError(sttError)
  }, [sttError])

  useEffect(() => {
    if (ttsError) setError(ttsError)
  }, [ttsError])

  // ── Screen share (Phase 2.4) ───────────────────────────────────────────────

  // Checkout leaves the page, which ends the call, so save the session summary
  // first, the same way End Call does. keepalive lets it finish after navigation.
  const startCheckout = useCallback(async () => {
    setUpgrading(true)
    try {
      const res = await fetch('/api/billing/checkout', { method: 'POST' })
      const parsed = CheckoutSchema.safeParse(await res.json().catch(() => null))
      if (!res.ok || !parsed.success) throw new Error('checkout failed')
      if (messages.length >= 4) {
        const body = JSON.stringify({ messages })
        void fetch('/api/memory/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          // Browsers reject keepalive bodies over 64 KB
          keepalive: body.length < 60_000,
        }).catch(() => {})
      }
      window.location.assign(parsed.data.url)
    } catch {
      setError('Could not open checkout. Please try again.')
      setUpgrading(false)
    }
  }, [messages])

  const toggleScreenShare = useCallback(async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current = null
      setScreenSharing(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      })
      screenStreamRef.current = stream
      // User can stop sharing from the browser's own UI
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        screenStreamRef.current = null
        setScreenSharing(false)
      })
      setScreenSharing(true)
    } catch {
      // Picker dismissed — no-op
    }
  }, [screenSharing])

  // Bind the stream once the <video> is in the DOM
  useEffect(() => {
    if (screenSharing && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current
    }
  }, [screenSharing])

  const captureScreenFrame = useCallback((): string | null => {
    const video = screenVideoRef.current
    if (!video || !screenSharing || video.videoWidth === 0) return null
    const maxW = 1280
    const scale = Math.min(1, maxW / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.7)
  }, [screenSharing])

  const handlePTTStart = useCallback(() => {
    setError(null)
    setLimitNotice(null)

    // Interrupt avatar mid-speech
    if (callState === 'speaking') {
      cancelSpeech()
      llmAbortRef.current?.abort()
    }

    if (callState !== 'idle' && callState !== 'speaking') return

    startRecognition()
    setCallState('listening')
  }, [callState, startRecognition, cancelSpeech])

  const handlePTTEnd = useCallback(async () => {
    if (callState !== 'listening') return

    setCallState('thinking')

    // Stop recording and wait for Whisper to return the transcript
    const userText = (await stopRecognition()).trim()

    if (!userText) {
      setCallState('idle')
      return
    }

    const userMsg: Message = { role: 'user', content: userText }
    const nextMessages: Message[] = [...messages, userMsg]
    setMessages(nextMessages)

    // Attach the current screen frame so the avatar can "see" the work
    const image = screenSharing ? captureScreenFrame() : null

    // ── LLM (streaming) ──────────────────────────────────────────────────────
    let fullResponse = ''
    try {
      llmAbortRef.current = new AbortController()
      const llmRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages,
          mode: vivaMode ? 'viva' : 'study',
          ...(image ? { image } : {}),
        }),
        signal: llmAbortRef.current.signal,
      })

      if (llmRes.status === 429) {
        const limited = LimitSchema.safeParse(await llmRes.json().catch(() => null))
        if (limited.success) {
          const { limit, resetsAt, canUpgrade: upgradable } = limited.data
          const time = new Date(resetsAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
          setHostedRemaining(0)
          setCanUpgrade(upgradable === true)
          setLimitNotice(
            limit === 0
              ? 'Add your own API key to start talking.'
              : `You've reached today's message limit (${limit}). It resets at ${time}.`,
          )
          setCallState('idle')
          return
        }
      }

      if (!llmRes.ok || !llmRes.body) throw new Error('LLM request failed')

      // Absent for BYOK and unlimited deployments
      const remaining = llmRes.headers.get('X-Hosted-Remaining')
      setHostedRemaining(remaining === null ? null : Number(remaining))

      const reader = llmRes.body.getReader()
      const dec = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        fullResponse += dec.decode(value, { stream: true })
        setStreamingText(fullResponse)
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setStreamingText('')
        setCallState('idle')
        return
      }
      setError('LLM error. Check your Anthropic key and try again.')
      setStreamingText('')
      setCallState('idle')
      return
    }

    if (!fullResponse.trim()) {
      setError('Received an empty response. Check your Anthropic key and try again.')
      setCallState('idle')
      return
    }

    const assistantMsg: Message = { role: 'assistant', content: fullResponse }
    setMessages((prev) => [...prev, assistantMsg])
    setStreamingText('')

    // ── TTS (OpenAI via /api/tts → Web Audio) ────────────────────────────────
    // callState stays 'thinking' while TTS audio is fetched and decoded.
    // onStart fires when audio actually begins playing → transition to 'speaking'.
    speak(
      fullResponse,
      () => setCallState('speaking'),  // onStart
      () => setCallState('idle'),       // onEnd
    )
  }, [callState, messages, stopRecognition, speak, screenSharing, captureScreenFrame, vivaMode])

  const handleEndCall = useCallback(() => {
    cancelSpeech()
    llmAbortRef.current?.abort()
    screenStreamRef.current?.getTracks().forEach((t) => t.stop())

    // Fire-and-forget: generate session summary in the background.
    // We don't await so the user navigates home immediately.
    if (messages.length >= 4) {
      void fetch('/api/memory/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
      })
    }

    router.push('/')
  }, [cancelSpeech, messages, router])

  // ── Render ────────────────────────────────────────────────────────────────

  if (!mounted) {
    return <div className="h-screen bg-surface" />
  }

  if (!sttSupported || !ttsSupported) {
    return (
      <main className="h-screen flex items-center justify-center bg-surface px-6">
        <div className="max-w-md text-center">
          <div className="text-4xl mb-4">⚠️</div>
          <h1 className="text-xl font-semibold text-gray-200 mb-3">Unsupported Browser</h1>
          <p className="text-gray-400 leading-relaxed">
            StudyBuddy requires <strong className="text-gray-200">MediaRecorder</strong> support.
            Please use a modern version of Chrome, Firefox, Edge, or Safari 14+.
          </p>
          <button
            onClick={() => router.push('/')}
            className="mt-6 px-5 py-2.5 rounded-lg bg-surface-overlay text-gray-300 hover:text-white transition-colors text-sm"
          >
            ← Back
          </button>
        </div>
      </main>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-surface p-3 gap-3 overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-400" />
          <span className="text-sm font-semibold text-gray-300">StudyBuddy AI</span>
          {vivaMode && (
            <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-md bg-red-950/60 text-red-300 border border-red-800/40">
              Mock viva
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {hostedRemaining !== null && (
            <span className="text-xs text-gray-400">
              {hostedRemaining} {hostedRemaining === 1 ? 'message' : 'messages'} left today
            </span>
          )}
          <button
            onClick={toggleScreenShare}
            className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${
              screenSharing
                ? 'bg-accent/20 text-accent border border-accent/30'
                : 'bg-surface-overlay text-gray-400 hover:text-gray-200 border border-white/5'
            }`}
          >
            {screenSharing ? '◉ Sharing screen' : 'Share screen'}
          </button>
          <span className="text-xs text-gray-600">Phase 2</span>
        </div>
      </header>

      {/* Main area */}
      <div className="flex-1 flex gap-3 min-h-0">
        {/* Left: avatar + webcam overlay */}
        <div className="relative flex-1 min-w-0">
          <AvatarTile state={callState} isSpeaking={isSpeaking} analyserRef={analyserRef} />
          <div className="absolute bottom-4 right-4">
            <UserVideoTile />
          </div>
          {/* Screen-share preview — video stays mounted so frames can be captured */}
          <div
            className={`absolute bottom-4 left-4 ${
              screenSharing ? 'block' : 'hidden'
            }`}
          >
            <div className="relative w-44 h-28 rounded-xl overflow-hidden bg-black border border-accent/30">
              <video
                ref={screenVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain"
              />
              <span className="absolute bottom-1 left-2 text-[10px] text-accent">
                Your screen
              </span>
            </div>
          </div>
        </div>

        {/* Right: chat panel */}
        <div className="w-80 flex-shrink-0">
          <ChatPanel messages={messages} streamingText={streamingText} />
        </div>
      </div>

      {/* Recording indicator while Whisper STT is active */}
      {isListening && (
        <div className="text-sm text-red-400 text-center px-6 animate-pulse" aria-live="polite">
          Recording… release to send
        </div>
      )}

      {/* Daily limit — settings open in a new tab so this session isn't lost */}
      {limitNotice && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 bg-accent/10 border border-accent/30
                     text-gray-200 text-sm px-4 py-2.5 rounded-xl"
        >
          <span>{limitNotice} Your session is still open.</span>
          <div className="flex items-center gap-4">
            {canUpgrade && (
              <button
                onClick={startCheckout}
                disabled={upgrading}
                className="font-semibold text-white bg-accent hover:bg-accent/80 disabled:opacity-60
                           px-3 py-1.5 rounded-lg whitespace-nowrap"
              >
                {upgrading ? 'Opening checkout…' : 'Upgrade for more messages'}
              </button>
            )}
            <a
              href="/settings"
              target="_blank"
              rel="noopener"
              className="font-semibold text-accent hover:underline whitespace-nowrap"
            >
              Use your own API key
            </a>
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 bg-red-950/60 border border-red-800/50
                     text-red-300 text-sm px-4 py-2.5 rounded-xl"
        >
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-red-400 hover:text-red-200"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {/* Control bar */}
      <ControlBar
        callState={callState}
        onPTTStart={handlePTTStart}
        onPTTEnd={handlePTTEnd}
        onEndCall={handleEndCall}
      />
    </div>
  )
}
