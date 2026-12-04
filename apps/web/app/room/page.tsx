'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'

interface Member {
  display: string
  isYou: boolean
}

const FOCUS_MIN = 25
const BREAK_MIN = 5

export default function RoomPage() {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [joined, setJoined] = useState(false)
  const [members, setMembers] = useState<Member[]>([])

  // Local body-doubling timer (true cross-user sync needs the realtime server)
  const [phase, setPhase] = useState<'focus' | 'break'>('focus')
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_MIN * 60)
  const [running, setRunning] = useState(false)

  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const beat = useCallback(
    async (leaving = false) => {
      try {
        const res = await fetch('/api/room', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code.trim(), display: name.trim(), leaving }),
        })
        const d = await res.json()
        if (!leaving) setMembers(d.members ?? [])
      } catch {
        /* transient — next beat retries */
      }
    },
    [code, name],
  )

  const join = useCallback(async () => {
    if (!code.trim() || !name.trim()) return
    setJoined(true)
    await beat()
    heartbeatRef.current = setInterval(beat, 8000)
  }, [code, name, beat])

  const leave = useCallback(() => {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current)
    heartbeatRef.current = null
    void beat(true)
    setJoined(false)
    setMembers([])
  }, [beat])

  useEffect(() => {
    return () => {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current)
    }
  }, [])

  // Timer tick
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1
        const next = phase === 'focus' ? 'break' : 'focus'
        setPhase(next)
        return (next === 'focus' ? FOCUS_MIN : BREAK_MIN) * 60
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running, phase])

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  if (!joined) {
    return (
      <main className="min-h-screen bg-surface px-6 py-10">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-2xl font-bold text-gray-100">Co-working Room</h1>
            <Link href="/" className="text-sm text-gray-400 hover:text-gray-200">
              ← Back
            </Link>
          </div>
          <p className="text-sm text-gray-400 mb-6 leading-relaxed">
            Silent body-doubling: join a shared room code with others and work alongside
            them with a shared focus rhythm. Presence updates live.
          </p>
          <div className="bg-surface-raised rounded-2xl p-6 space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your display name"
              className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                         text-gray-200 text-sm focus:outline-none focus:border-accent"
            />
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Room code (share it with others)"
              className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                         text-gray-200 text-sm focus:outline-none focus:border-accent"
            />
            <button
              onClick={join}
              disabled={!code.trim() || !name.trim()}
              className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50
                         transition-colors text-white font-semibold rounded-xl py-2.5 text-sm"
            >
              Join room
            </button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-md mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-100">
            Room <span className="text-accent">{code}</span>
          </h1>
          <button onClick={leave} className="text-sm text-gray-400 hover:text-gray-200">
            Leave
          </button>
        </div>

        <div className="bg-surface-raised rounded-2xl p-6 mb-6 text-center">
          <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">
            {phase === 'focus' ? 'Focus' : 'Break'}
          </p>
          <p className="text-5xl font-bold text-gray-100 tabular-nums mb-4">
            {mm}:{ss}
          </p>
          <button
            onClick={() => setRunning((r) => !r)}
            className="bg-accent hover:bg-accent-hover transition-colors text-white
                       font-semibold rounded-xl px-6 py-2 text-sm"
          >
            {running ? 'Pause' : 'Start'}
          </button>
        </div>

        <div className="bg-surface-raised rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">
            In the room ({members.length})
          </h2>
          <ul className="space-y-2">
            {members.map((m, i) => (
              <li key={i} className="flex items-center gap-3 text-sm text-gray-300">
                <span className="w-2 h-2 rounded-full bg-green-400" />
                {m.display}
                {m.isYou && <span className="text-xs text-gray-600">(you)</span>}
              </li>
            ))}
            {members.length === 0 && (
              <li className="text-sm text-gray-600">Waiting for others…</li>
            )}
          </ul>
        </div>
      </div>
    </main>
  )
}
