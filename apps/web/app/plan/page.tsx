'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'

type Horizon = '3-month' | '6-month'

interface Plan {
  id: string
  horizon: Horizon
  content: string
  created_at: string
}

export default function PlanPage() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [horizon, setHorizon] = useState<Horizon>('3-month')
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/plan')
      .then((r) => r.json())
      .then((d: { plan: Plan | null }) => {
        setPlan(d.plan)
        if (d.plan) setHorizon(d.plan.horizon)
      })
      .catch(() => setError('Could not load plan'))
      .finally(() => setLoading(false))
  }, [])

  const generate = useCallback(async () => {
    setGenerating(true)
    setError('')
    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ horizon }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error ?? 'Generation failed')
      setPlan(d.plan)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed')
    } finally {
      setGenerating(false)
    }
  }, [horizon])

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-100">Research Plan</h1>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
            ← Back
          </Link>
        </div>

        <p className="text-sm text-gray-400 mb-6 leading-relaxed">
          A long-horizon plan generated from your profile, goals, and recent sessions.
          Regenerate it as your project evolves — StudyBuddy steers conversations toward it.
        </p>

        <div className="bg-surface-raised rounded-2xl p-6 mb-6 flex items-center gap-3">
          <select
            value={horizon}
            onChange={(e) => setHorizon(e.target.value as Horizon)}
            className="px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                       text-gray-200 text-sm focus:outline-none focus:border-accent"
          >
            <option value="3-month">3-month plan</option>
            <option value="6-month">6-month plan</option>
          </select>
          <button
            onClick={generate}
            disabled={generating}
            className="bg-accent hover:bg-accent-hover disabled:opacity-50 transition-colors
                       text-white font-semibold rounded-xl px-5 py-2.5 text-sm"
          >
            {generating ? 'Generating…' : plan ? 'Regenerate' : 'Generate plan'}
          </button>
          {error && <span className="text-sm text-red-400">{error}</span>}
        </div>

        <div className="bg-surface-raised rounded-2xl p-6">
          {loading ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : plan ? (
            <>
              <p className="text-xs text-gray-600 mb-4">
                {plan.horizon} · generated {new Date(plan.created_at).toLocaleString()}
              </p>
              <pre className="whitespace-pre-wrap text-sm text-gray-300 leading-relaxed font-sans">
                {plan.content}
              </pre>
            </>
          ) : (
            <p className="text-sm text-gray-600">
              No plan yet. Pick a horizon and generate one.
            </p>
          )}
        </div>
      </div>
    </main>
  )
}
