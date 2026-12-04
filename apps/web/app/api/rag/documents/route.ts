import { NextRequest } from 'next/server'
import { resolveUserId } from '@/lib/auth'
import { listDocuments, deleteDocument } from '@/lib/rag'

export async function GET() {
  const userId = await resolveUserId()
  return Response.json({ documents: listDocuments(userId) })
}

export async function DELETE(req: NextRequest) {
  const userId = await resolveUserId()
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return Response.json({ error: 'Missing id' }, { status: 400 })
  deleteDocument(userId, id)
  return Response.json({ ok: true })
}
