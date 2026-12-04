'use client'

import type { CallState } from '@/lib/types'

interface Props {
  callState: CallState
  onPTTStart: () => void
  onPTTEnd: () => void
  onEndCall: () => void
}

const PTT_STYLES: Record<CallState, string> = {
  idle: 'bg-accent hover:bg-accent-hover active:scale-95',
  listening: 'bg-red-500 scale-105 shadow-[0_0_0_4px_rgba(239,68,68,0.25)]',
  thinking: 'bg-yellow-500/80 cursor-not-allowed',
  speaking: 'bg-green-600 hover:bg-green-500 active:scale-95',
}

const PTT_LABEL: Record<CallState, string> = {
  idle: 'Hold to Talk',
  listening: 'Release to Send',
  thinking: 'Processing…',
  speaking: 'Interrupt',
}

export default function ControlBar({ callState, onPTTStart, onPTTEnd, onEndCall }: Props) {
  const isDisabled = callState === 'thinking'

  const handlePTTInteraction = () => {
    if (callState === 'speaking') {
      // Interrupt: treat as PTT start
      onPTTStart()
    } else if (callState === 'idle') {
      onPTTStart()
    }
  }

  return (
    <div className="flex items-center justify-center gap-6 py-4 px-6 bg-surface-raised rounded-2xl">
      {/* Push-to-talk */}
      <button
        className={`
          flex items-center gap-3 px-8 py-3.5 rounded-xl font-semibold text-white
          transition-all duration-150 select-none
          ${PTT_STYLES[callState]}
          ${isDisabled ? 'opacity-60' : ''}
        `}
        disabled={isDisabled}
        onMouseDown={handlePTTInteraction}
        onMouseUp={callState === 'listening' ? onPTTEnd : undefined}
        onTouchStart={(e) => { e.preventDefault(); handlePTTInteraction() }}
        onTouchEnd={(e) => { e.preventDefault(); if (callState === 'listening') onPTTEnd() }}
        aria-label={PTT_LABEL[callState]}
        aria-pressed={callState === 'listening'}
      >
        <MicIcon state={callState} />
        <span>{PTT_LABEL[callState]}</span>
      </button>

      {/* End call */}
      <button
        onClick={onEndCall}
        className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-500 transition-colors
                   flex items-center justify-center text-white active:scale-95"
        aria-label="End call"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M1.5 8.25a1.5 1.5 0 0 1 1.5-1.5h3.75c.621 0 1.125.504 1.125 1.125v2.25c0 .621-.504 1.125-1.125 1.125H6a.75.75 0 0 0-.75.75v.75l1.5 1.5a10.5 10.5 0 0 0 6.75 2.625h.375c.621 0 1.125-.504 1.125-1.125v-.75a.75.75 0 0 0-.75-.75h-.75a1.125 1.125 0 0 1-1.125-1.125V9.375c0-.621.504-1.125 1.125-1.125H18a1.5 1.5 0 0 1 1.5 1.5v2.625a12 12 0 0 1-18 0V8.25Z" />
        </svg>
      </button>
    </div>
  )
}

function MicIcon({ state }: { state: CallState }) {
  if (state === 'listening') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="animate-pulse">
        <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
        <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" />
      <path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" />
    </svg>
  )
}
