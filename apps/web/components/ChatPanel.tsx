'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { MAX_TYPED_MESSAGE_CHARS, prepareTypedMessage } from '@/lib/compose'
import type { Message } from '@/lib/types'

interface Props {
  messages: Message[]
  streamingText: string
  onSend: (text: string) => void
  canSend: boolean
}

export default function ChatPanel({ messages, streamingText, onSend, canSend }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState('')

  const submit = () => {
    const text = prepareTypedMessage(draft)
    if (!text || !canSend) return
    onSend(text)
    setDraft('')
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit()
  }

  // Enter sends, Shift+Enter adds a new line (same as most chat apps)
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streamingText])

  return (
    <div className="flex flex-col h-full bg-surface-raised rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-white/5">
        <h2 className="text-sm font-semibold text-gray-400">Transcript</h2>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 text-sm" role="log" aria-live="polite">
        {messages.length === 0 && !streamingText && (
          <p className="text-gray-600 text-center mt-8">Hold to Talk or type below to start the session.</p>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center mt-0.5">
                <span className="text-[9px] font-bold text-accent">SB</span>
              </div>
            )}
            <div
              className={`max-w-[80%] rounded-2xl px-3 py-2 leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-accent/20 text-gray-200 rounded-br-sm'
                  : 'bg-surface-overlay text-gray-200 rounded-bl-sm'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {/* Streaming in-progress response */}
        {streamingText && (
          <div className="flex gap-2 justify-start">
            <div className="w-6 h-6 rounded-full bg-accent/20 flex-shrink-0 flex items-center justify-center mt-0.5">
              <span className="text-[9px] font-bold text-accent">SB</span>
            </div>
            <div className="max-w-[80%] rounded-2xl rounded-bl-sm px-3 py-2 bg-surface-overlay text-gray-200 leading-relaxed">
              {streamingText}
              <span className="inline-block w-1.5 h-3.5 bg-gray-400 ml-0.5 animate-pulse align-middle" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex items-end gap-2 p-3 border-t border-white/5">
        <label htmlFor="chat-input" className="sr-only">
          Type a message
        </label>
        <textarea
          id="chat-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={MAX_TYPED_MESSAGE_CHARS}
          rows={2}
          placeholder="Type a message…"
          className="flex-1 resize-none rounded-xl bg-surface-overlay px-3 py-2 text-sm text-gray-200
                     placeholder:text-gray-600 border border-white/5 focus:outline-none focus:border-accent/50"
        />
        <button
          type="submit"
          disabled={!canSend || !draft.trim()}
          className="px-3 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold
                     disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Send
        </button>
      </form>
    </div>
  )
}
