'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'

type Provider = 'hosted' | 'anthropic' | 'openai'

const MODELS: Record<Provider, { value: string; label: string }[]> = {
  hosted: [],
  anthropic: [
    { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6 — fast + capable' },
    { value: 'claude-opus-4-7', label: 'Claude Opus 4.7 — smartest' },
    { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5 — fastest' },
  ],
  openai: [
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4o-mini', label: 'GPT-4o mini — cheapest' },
    { value: 'o1', label: 'o1 — reasoning' },
  ],
}

const PROVIDER_LABEL: Record<Provider, string> = {
  hosted: 'Hosted default (no key needed — billed to StudyBuddy)',
  anthropic: 'Anthropic (your key)',
  openai: 'OpenAI (your key)',
}

type Persona = 'supervisor' | 'coach' | 'peer'

const PERSONA_LABEL: Record<Persona, string> = {
  supervisor: 'Strict supervisor — direct, demanding, high bar',
  coach: 'Encouraging coach — warm, motivating, supportive',
  peer: 'Peer co-worker — casual, collaborative',
}

export default function SettingsPage() {
  const [provider, setProvider] = useState<Provider>('hosted')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [persona, setPersona] = useState<Persona>('coach')
  const [status, setStatus] = useState<'idle' | 'loading' | 'saving' | 'saved' | 'error'>('loading')
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((s: { provider: Provider; model: string; hasKey: boolean; persona: Persona }) => {
        setProvider(s.provider)
        setModel(s.model)
        setHasKey(s.hasKey)
        setPersona(s.persona)
        setStatus('idle')
      })
      .catch(() => setStatus('error'))
  }, [])

  const onSave = useCallback(async () => {
    setStatus('saving')
    setErrorMsg('')
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, model, apiKey, persona }),
      })
      if (!res.ok) throw new Error('Save failed')
      const s = (await res.json()) as {
        provider: Provider
        model: string
        hasKey: boolean
        persona: Persona
      }
      setProvider(s.provider)
      setModel(s.model)
      setHasKey(s.hasKey)
      setPersona(s.persona)
      setApiKey('')
      setStatus('saved')
      setTimeout(() => setStatus('idle'), 2500)
    } catch {
      setStatus('error')
      setErrorMsg('Could not save settings. Try again.')
    }
  }, [provider, model, apiKey, persona])

  const needsKey = provider !== 'hosted'

  const [confirmText, setConfirmText] = useState('')
  const [deleteState, setDeleteState] = useState<'idle' | 'deleting' | 'error'>('idle')
  const [deleteMsg, setDeleteMsg] = useState('')

  const onDeleteAccount = useCallback(async () => {
    setDeleteState('deleting')
    setDeleteMsg('')
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: confirmText }),
      })
      const body = (await res.json().catch(() => ({}))) as { dataDeleted?: boolean }
      if (!res.ok) {
        setDeleteState('error')
        setDeleteMsg(
          body.dataDeleted
            ? 'Your data is deleted, but your sign-in account could not be removed. Try again.'
            : 'Nothing was deleted. Try again.',
        )
        return
      }
      // Full reload so no deleted data stays in memory and the dead session is dropped
      window.location.href = '/'
    } catch {
      setDeleteState('error')
      setDeleteMsg('Could not reach the server. Nothing was deleted.')
    }
  }, [confirmText])

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-100">Settings</h1>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
            ← Back
          </Link>
        </div>

        <div className="bg-surface-raised rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-gray-300 mb-3">Model provider</h2>
            <div className="space-y-2">
              {(Object.keys(PROVIDER_LABEL) as Provider[]).map((p) => (
                <label
                  key={p}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer border transition-colors ${
                    provider === p
                      ? 'border-accent bg-accent/10'
                      : 'border-white/5 bg-surface-overlay hover:border-white/10'
                  }`}
                >
                  <input
                    type="radio"
                    name="provider"
                    checked={provider === p}
                    onChange={() => {
                      setProvider(p)
                      setModel(MODELS[p][0]?.value ?? '')
                    }}
                    className="accent-accent"
                  />
                  <span className="text-sm text-gray-300">{PROVIDER_LABEL[p]}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-gray-300 mb-3">Avatar persona</h2>
            <div className="space-y-2">
              {(Object.keys(PERSONA_LABEL) as Persona[]).map((p) => (
                <label
                  key={p}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer border transition-colors ${
                    persona === p
                      ? 'border-accent bg-accent/10'
                      : 'border-white/5 bg-surface-overlay hover:border-white/10'
                  }`}
                >
                  <input
                    type="radio"
                    name="persona"
                    checked={persona === p}
                    onChange={() => setPersona(p)}
                    className="accent-accent"
                  />
                  <span className="text-sm text-gray-300">{PERSONA_LABEL[p]}</span>
                </label>
              ))}
            </div>
          </div>

          {needsKey && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  API key
                  {hasKey && (
                    <span className="ml-2 text-xs font-normal text-green-400">
                      ✓ a key is saved — leave blank to keep it
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={hasKey ? '••••••••••••••••' : 'sk-...'}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                             text-gray-200 text-sm focus:outline-none focus:border-accent"
                />
                <p className="mt-2 text-xs text-gray-600">
                  Stored encrypted at rest. Never logged or sent anywhere except your chosen
                  provider.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">Model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                             text-gray-200 text-sm focus:outline-none focus:border-accent"
                >
                  {MODELS[provider].map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex items-center gap-4 pt-2">
            <button
              onClick={onSave}
              disabled={status === 'saving' || status === 'loading'}
              className="bg-accent hover:bg-accent-hover disabled:opacity-50 transition-colors
                         text-white font-semibold rounded-xl px-6 py-2.5 text-sm"
            >
              {status === 'saving' ? 'Saving…' : 'Save'}
            </button>
            {status === 'saved' && <span className="text-sm text-green-400">Saved ✓</span>}
            {status === 'error' && (
              <span className="text-sm text-red-400">{errorMsg || 'Error loading settings'}</span>
            )}
          </div>
        </div>

        <section
          aria-labelledby="delete-heading"
          className="mt-8 rounded-2xl border border-red-500/30 p-6 space-y-3"
        >
          <h2 id="delete-heading" className="text-sm font-semibold text-red-300">
            Delete account and data
          </h2>
          <p className="text-xs text-gray-400">
            Permanently deletes your project profile, session summaries, uploaded papers and their
            search index, goals, plans, settings and saved API key, then your sign-in account. This
            cannot be undone.
          </p>
          <label htmlFor="delete-confirm" className="block text-xs text-gray-400">
            Type DELETE to confirm
          </label>
          <input
            id="delete-confirm"
            type="text"
            autoComplete="off"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-surface-overlay border border-white/5
                       text-gray-200 text-sm focus:outline-none focus:border-red-400"
          />
          <div className="flex items-center gap-4">
            <button
              onClick={onDeleteAccount}
              disabled={confirmText !== 'DELETE' || deleteState === 'deleting'}
              className="bg-red-600 hover:bg-red-500 disabled:opacity-40 transition-colors
                         text-white font-semibold rounded-xl px-6 py-2.5 text-sm"
            >
              {deleteState === 'deleting' ? 'Deleting…' : 'Delete everything'}
            </button>
            {deleteState === 'error' && (
              <span role="alert" className="text-sm text-red-400">
                {deleteMsg}
              </span>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
