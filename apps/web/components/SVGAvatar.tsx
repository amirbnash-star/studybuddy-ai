'use client'

import { useEffect, useRef, type MutableRefObject } from 'react'
import type { CallState } from '@/lib/types'

interface Props {
  state: CallState
  isSpeaking: boolean
  analyserRef: MutableRefObject<AnalyserNode | null>
}

const STATE_LABEL: Record<CallState, string> = {
  idle: '',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Speaking',
}

const STATE_DOT: Record<CallState, string> = {
  idle: 'bg-gray-600',
  listening: 'bg-red-500',
  thinking: 'bg-yellow-400',
  speaking: 'bg-green-400',
}

export default function SVGAvatar({ state, isSpeaking, analyserRef }: Props) {
  const mouthRef = useRef<SVGEllipseElement>(null)
  const animFrameRef = useRef<number>(0)

  useEffect(() => {
    if (!isSpeaking) {
      cancelAnimationFrame(animFrameRef.current)
      if (mouthRef.current) mouthRef.current.setAttribute('ry', '3')
      return
    }

    const dataArray = new Uint8Array(128)
    const startTime = performance.now()

    const tick = (now: number) => {
      let ry: number
      if (analyserRef.current) {
        // Real audio amplitude from OpenAI TTS
        analyserRef.current.getByteTimeDomainData(dataArray)
        let sum = 0
        for (const v of dataArray) {
          const n = (v - 128) / 128
          sum += n * n
        }
        ry = 3 + Math.sqrt(sum / dataArray.length) * 18
      } else {
        // Sine fallback for browser speechSynthesis (no audio data available)
        const elapsed = (now - startTime) / 1000
        ry = 3 + Math.abs(Math.sin(elapsed * Math.PI * 3.5)) * 11
      }
      mouthRef.current?.setAttribute('ry', ry.toFixed(1))
      animFrameRef.current = requestAnimationFrame(tick)
    }

    animFrameRef.current = requestAnimationFrame((t) => tick(t))
    return () => cancelAnimationFrame(animFrameRef.current)
  }, [isSpeaking, analyserRef])

  const isThinking = state === 'thinking'

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full">
      <svg viewBox="0 0 200 200" className="w-52 h-52 select-none" aria-label="StudyBuddy avatar" role="img">
        <circle cx="100" cy="100" r="82" fill="#2a3040" />
        <circle cx="100" cy="100" r="78" fill="#323a4f" />
        <ellipse cx="74" cy="88" rx="10" ry="11" fill="white" />
        <ellipse cx="126" cy="88" rx="10" ry="11" fill="white" />
        <circle cx="76" cy="90" r="5.5" fill="#1a1d27" />
        <circle cx="124" cy="90" r="5.5" fill="#1a1d27" />
        <circle cx="78" cy="88" r="2" fill="white" opacity="0.6" />
        <circle cx="126" cy="88" r="2" fill="white" opacity="0.6" />
        {isThinking && (
          <>
            <path d="M64 72 Q74 66 84 72" stroke="#9ca3af" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M116 72 Q126 66 136 72" stroke="#9ca3af" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </>
        )}
        <ellipse ref={mouthRef} cx="100" cy="132" rx="22" ry="3" fill="#1a1d27" />
        <path d="M48 190 Q100 170 152 190" fill="#2a3040" />
        <path d="M85 175 L100 165 L115 175" fill="#3d4a66" />
      </svg>

      <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-2">
        {state !== 'idle' && (
          <>
            <span className={`w-2 h-2 rounded-full ${STATE_DOT[state]} ${state === 'listening' ? 'animate-pulse' : ''}`} />
            <span className="text-xs text-gray-400 font-medium">{STATE_LABEL[state]}</span>
          </>
        )}
      </div>

      <div className="absolute top-4 left-4">
        <span className="text-xs text-gray-500 font-medium">StudyBuddy</span>
      </div>
    </div>
  )
}
