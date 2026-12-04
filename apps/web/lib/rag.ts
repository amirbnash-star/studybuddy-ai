import { randomUUID } from 'crypto'
import { getDb } from './db'
import { embed, cosineSimilarity } from './embeddings'

// ── Text extraction ───────────────────────────────────────────────────────────

export async function extractText(filename: string, buf: Buffer): Promise<string> {
  const lower = filename.toLowerCase()

  if (lower.endsWith('.pdf')) {
    // unpdf is pure-JS / serverless-safe (no native deps — important on Node 24)
    const { getDocumentProxy, extractText: extractPdf } = await import('unpdf')
    const pdf = await getDocumentProxy(new Uint8Array(buf))
    const { text } = await extractPdf(pdf, { mergePages: true })
    return text
  }

  if (lower.endsWith('.bib')) {
    // BibTeX is what Zotero / Mendeley / Overleaf export — turn each entry
    // into a readable paragraph so it embeds and retrieves like any source.
    return bibtexToText(buf.toString('utf-8'))
  }

  // .txt / .md / anything text-like
  return buf.toString('utf-8')
}

function bibtexToText(bib: string): string {
  const entries = bib.match(/@\w+\s*\{[^@]*\}/gs) ?? []
  const out: string[] = []
  for (const e of entries) {
    const field = (name: string) =>
      new RegExp(`${name}\\s*=\\s*[{"]([^}"]*)[}"]`, 'is').exec(e)?.[1]?.replace(/\s+/g, ' ').trim()
    const title = field('title')
    if (!title) continue
    const parts = [
      title,
      field('author') && `Authors: ${field('author')}`,
      field('year') && `Year: ${field('year')}`,
      (field('journal') || field('booktitle')) &&
        `Venue: ${field('journal') || field('booktitle')}`,
      field('doi') && `DOI: ${field('doi')}`,
      field('abstract') && `Abstract: ${field('abstract')}`,
    ].filter(Boolean)
    out.push(parts.join('. '))
  }
  if (out.length === 0) throw new Error('No BibTeX entries with a title found')
  return out.join('\n\n')
}

// ── Chunking ──────────────────────────────────────────────────────────────────

export function chunkText(text: string, size = 3000, overlap = 300): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []

  const chunks: string[] = []
  let i = 0
  while (i < clean.length) {
    let end = Math.min(i + size, clean.length)
    if (end < clean.length) {
      // Prefer breaking at a space so we don't split mid-word
      const lastSpace = clean.lastIndexOf(' ', end)
      if (lastSpace > i + size * 0.5) end = lastSpace
    }
    chunks.push(clean.slice(i, end).trim())
    if (end >= clean.length) break
    i = end - overlap
  }
  return chunks
}

// ── Ingest ────────────────────────────────────────────────────────────────────

export interface IngestResult {
  documentId: string
  chunkCount: number
  embedded: boolean
}

export async function ingestDocument(
  userId: string,
  filename: string,
  buf: Buffer,
): Promise<IngestResult> {
  const text = await extractText(filename, buf)
  const chunks = chunkText(text)
  if (chunks.length === 0) throw new Error('No extractable text found in file')

  const vectors = await embed(chunks) // null when no OPENAI_API_KEY
  const embedded = vectors !== null

  const db = getDb()
  const documentId = randomUUID()
  const now = new Date().toISOString()

  db.prepare(
    `INSERT INTO documents (id, user_id, filename, chunk_count, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(documentId, userId, filename, chunks.length, now)

  const insert = db.prepare(
    `INSERT INTO doc_chunks (id, document_id, user_id, chunk_index, content, embedding, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
  chunks.forEach((content, idx) => {
    const emb = vectors ? JSON.stringify(vectors[idx]) : null
    insert.run(randomUUID(), documentId, userId, idx, content, emb, now)
  })

  return { documentId, chunkCount: chunks.length, embedded }
}

// ── Document management ───────────────────────────────────────────────────────

export interface DocumentRow {
  id: string
  filename: string
  chunk_count: number
  created_at: string
}

export function listDocuments(userId: string): DocumentRow[] {
  return getDb()
    .prepare(
      `SELECT id, filename, chunk_count, created_at
       FROM documents WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(userId) as unknown as DocumentRow[]
}

export function deleteDocument(userId: string, documentId: string): void {
  const db = getDb()
  db.prepare('DELETE FROM doc_chunks WHERE document_id = ? AND user_id = ?').run(
    documentId,
    userId,
  )
  db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(documentId, userId)
}

// ── Retrieval ─────────────────────────────────────────────────────────────────

interface ChunkRow {
  content: string
  embedding: string | null
  filename: string
}

interface Hit {
  filename: string
  content: string
}

async function retrieve(userId: string, query: string, k = 5): Promise<Hit[]> {
  if (!query.trim()) return []

  const rows = getDb()
    .prepare(
      `SELECT c.content AS content, c.embedding AS embedding, d.filename AS filename
       FROM doc_chunks c JOIN documents d ON d.id = c.document_id
       WHERE c.user_id = ?`,
    )
    .all(userId) as unknown as ChunkRow[]

  if (rows.length === 0) return []

  const queryVec = (await embed([query]))?.[0]

  if (queryVec) {
    // Semantic search: cosine over stored embeddings
    return rows
      .filter((r) => r.embedding)
      .map((r) => ({
        filename: r.filename,
        content: r.content,
        score: cosineSimilarity(queryVec, JSON.parse(r.embedding as string) as number[]),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map(({ filename, content }) => ({ filename, content }))
  }

  // Keyword fallback (no embeddings available)
  const terms = query.toLowerCase().split(/\W+/).filter((t) => t.length > 2)
  return rows
    .map((r) => {
      const lc = r.content.toLowerCase()
      const score = terms.reduce((s, t) => s + (lc.includes(t) ? 1 : 0), 0)
      return { filename: r.filename, content: r.content, score }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ filename, content }) => ({ filename, content }))
}

/**
 * Builds the system-prompt block of relevant library excerpts for a query.
 * Returns '' when the user has no documents or nothing matches.
 */
export async function buildRagContext(userId: string, query: string): Promise<string> {
  const hits = await retrieve(userId, query)
  if (hits.length === 0) return ''

  const parts: string[] = [
    '---',
    "## Excerpts from the student's uploaded library",
    'These are retrieved from documents the student uploaded. When you use them, ' +
      'cite the source filename in parentheses. If you answer from general knowledge ' +
      'instead, say so explicitly. Never invent citations or DOIs.',
    '',
  ]
  for (const h of hits) {
    // Cap each excerpt so a few chunks can't blow the context budget
    const excerpt = h.content.length > 1500 ? `${h.content.slice(0, 1500)}…` : h.content
    parts.push(`### ${h.filename}`, excerpt, '')
  }
  return parts.join('\n')
}
