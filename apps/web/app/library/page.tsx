'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'

interface Doc {
  id: string
  filename: string
  chunk_count: number
  created_at: string
}

export default function LibraryPage() {
  const [docs, setDocs] = useState<Doc[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hasOpenAI, setHasOpenAI] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/rag/documents')
      const data = (await res.json()) as { documents: Doc[] }
      setDocs(data.documents)
    } catch {
      setError('Could not load documents')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    fetch('/api/config')
      .then((r) => r.json())
      .then(({ hasOpenAI: v }: { hasOpenAI: boolean }) => setHasOpenAI(v))
      .catch(() => setHasOpenAI(false))
  }, [refresh])

  const onUpload = useCallback(async () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/rag/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Upload failed')
      setNotice(
        `Added “${data.filename}” — ${data.chunkCount} chunks` +
          (data.embedded ? ' (semantic search enabled)' : ' (keyword search only — no OpenAI key)'),
      )
      if (fileRef.current) fileRef.current.value = ''
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }, [refresh])

  const onDelete = useCallback(
    async (id: string) => {
      setError('')
      try {
        await fetch(`/api/rag/documents?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
        await refresh()
      } catch {
        setError('Could not delete document')
      }
    },
    [refresh],
  )

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-gray-100">Library</h1>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
            ← Back
          </Link>
        </div>

        <p className="text-sm text-gray-400 mb-6 leading-relaxed">
          Upload papers, drafts, notes (PDF, TXT, Markdown) or a BibTeX <code>.bib</code>{' '}
          export from Zotero / Mendeley / Overleaf. StudyBuddy retrieves the most
          relevant passages during conversation and cites them by filename.
        </p>

        {hasOpenAI === false && (
          <div className="mb-6 text-xs text-yellow-300/90 bg-yellow-950/40 border border-yellow-800/40 rounded-xl px-4 py-3">
            No <code>OPENAI_API_KEY</code> set — uploads work, but retrieval uses keyword
            matching instead of semantic search. Add the key for much better results.
          </div>
        )}

        <div className="bg-surface-raised rounded-2xl p-6 mb-6">
          <div className="flex items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md,.markdown,.bib"
              className="text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0
                         file:bg-surface-overlay file:px-4 file:py-2 file:text-gray-300
                         file:text-sm file:cursor-pointer"
            />
            <button
              onClick={onUpload}
              disabled={uploading}
              className="bg-accent hover:bg-accent-hover disabled:opacity-50 transition-colors
                         text-white font-semibold rounded-xl px-5 py-2 text-sm whitespace-nowrap"
            >
              {uploading ? 'Processing…' : 'Upload'}
            </button>
          </div>
          {notice && <p className="mt-3 text-sm text-green-400">{notice}</p>}
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        </div>

        <div className="bg-surface-raised rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">
            Documents {docs.length > 0 && `(${docs.length})`}
          </h2>
          {loading ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : docs.length === 0 ? (
            <p className="text-sm text-gray-600">No documents yet.</p>
          ) : (
            <ul className="space-y-2">
              {docs.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between px-4 py-3 rounded-xl bg-surface-overlay"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-gray-200 truncate">{d.filename}</p>
                    <p className="text-xs text-gray-600">
                      {d.chunk_count} chunks · {new Date(d.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    onClick={() => onDelete(d.id)}
                    className="text-xs text-red-400 hover:text-red-300 ml-4"
                    aria-label={`Delete ${d.filename}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  )
}
