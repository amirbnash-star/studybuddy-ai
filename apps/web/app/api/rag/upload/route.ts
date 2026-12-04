import { NextRequest } from 'next/server'
import { resolveUserId } from '@/lib/auth'
import { ingestDocument } from '@/lib/rag'

const MAX_BYTES = 20 * 1024 * 1024 // 20 MB
const ALLOWED = ['.pdf', '.txt', '.md', '.markdown', '.bib']

export async function POST(req: NextRequest) {
  const userId = await resolveUserId()

  const form = await req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) {
    return Response.json({ error: 'No file provided' }, { status: 400 })
  }

  const name = file.name
  if (!ALLOWED.some((ext) => name.toLowerCase().endsWith(ext))) {
    return Response.json(
      { error: 'Unsupported file type. Upload PDF, TXT, or Markdown.' },
      { status: 400 },
    )
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: 'File exceeds 20 MB limit' }, { status: 400 })
  }

  try {
    const buf = Buffer.from(await file.arrayBuffer())
    const result = await ingestDocument(userId, name, buf)
    return Response.json({
      ok: true,
      filename: name,
      chunkCount: result.chunkCount,
      embedded: result.embedded,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to process file'
    return Response.json({ error: msg }, { status: 500 })
  }
}
