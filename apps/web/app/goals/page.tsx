'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'

type GoalStatus = 'active' | 'done' | 'abandoned'

interface Goal {
  id: string
  title: string
  detail: string
  due_date: string | null
  status: GoalStatus
  created_at: string
  completed_at: string | null
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([])
  const [loading, setLoading] = useState(true)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/goals')
      const data = (await res.json()) as { goals: Goal[] }
      setGoals(data.goals)
    } catch {
      setError('Could not load goals')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const addGoal = useCallback(async () => {
    if (!title.trim()) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          detail: detail.trim(),
          due_date: dueDate || null,
        }),
      })
      if (!res.ok) throw new Error('Failed to add goal')
      setTitle('')
      setDetail('')
      setDueDate('')
      await refresh()
    } catch {
      setError('Could not add goal')
    } finally {
      setSaving(false)
    }
  }, [title, detail, dueDate, refresh])

  const setStatus = useCallback(
    async (id: string, status: GoalStatus) => {
      await fetch('/api/goals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      await refresh()
    },
    [refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      await fetch(`/api/goals?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      await refresh()
    },
    [refresh],
  )

  const today = new Date().toISOString().slice(0, 10)
  const active = goals.filter((g) => g.status === 'active')
  const archived = goals.filter((g) => g.status !== 'active')

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-100">Goals & Milestones</h1>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
            ← Back
          </Link>
        </div>

        <p className="text-sm text-gray-400 mb-6 leading-relaxed">
          Track project milestones with deadlines. StudyBuddy checks in on these during
          calls and gently holds you accountable.
        </p>

        <div className="bg-surface-raised rounded-2xl p-6 mb-6 space-y-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Goal (e.g. Finish methodology chapter draft)"
            className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                       text-gray-200 text-sm focus:outline-none focus:border-accent"
          />
          <input
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="Detail (optional)"
            className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                       text-gray-200 text-sm focus:outline-none focus:border-accent"
          />
          <div className="flex items-center gap-3">
            <label className="text-xs text-gray-500">Due</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-4 py-2 rounded-xl bg-surface-overlay border border-white/5
                         text-gray-200 text-sm focus:outline-none focus:border-accent"
            />
            <button
              onClick={addGoal}
              disabled={saving || !title.trim()}
              className="ml-auto bg-accent hover:bg-accent-hover disabled:opacity-50
                         transition-colors text-white font-semibold rounded-xl px-5 py-2 text-sm"
            >
              {saving ? 'Adding…' : 'Add goal'}
            </button>
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <div className="bg-surface-raised rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">
            Active {active.length > 0 && `(${active.length})`}
          </h2>
          {loading ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : active.length === 0 ? (
            <p className="text-sm text-gray-600">No active goals.</p>
          ) : (
            <ul className="space-y-2">
              {active.map((g) => {
                const overdue = g.due_date && g.due_date < today
                return (
                  <li key={g.id} className="px-4 py-3 rounded-xl bg-surface-overlay">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm text-gray-200">{g.title}</p>
                        {g.detail && <p className="text-xs text-gray-500 mt-0.5">{g.detail}</p>}
                        {g.due_date && (
                          <p className={`text-xs mt-1 ${overdue ? 'text-red-400' : 'text-gray-600'}`}>
                            {overdue ? 'Overdue · ' : 'Due '}
                            {g.due_date}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => setStatus(g.id, 'done')}
                          className="text-xs text-green-400 hover:text-green-300"
                        >
                          Done
                        </button>
                        <button
                          onClick={() => setStatus(g.id, 'abandoned')}
                          className="text-xs text-gray-500 hover:text-gray-400"
                        >
                          Drop
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {archived.length > 0 && (
            <>
              <h2 className="text-sm font-semibold text-gray-300 mt-6 mb-3">History</h2>
              <ul className="space-y-1">
                {archived.map((g) => (
                  <li
                    key={g.id}
                    className="flex items-center justify-between px-4 py-2 text-sm"
                  >
                    <span
                      className={
                        g.status === 'done'
                          ? 'text-gray-500 line-through'
                          : 'text-gray-600 line-through'
                      }
                    >
                      {g.title}{' '}
                      <span className="text-xs no-underline">
                        {g.status === 'done' ? '✓ done' : 'dropped'}
                      </span>
                    </span>
                    <button
                      onClick={() => remove(g.id)}
                      className="text-xs text-gray-600 hover:text-red-400"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
