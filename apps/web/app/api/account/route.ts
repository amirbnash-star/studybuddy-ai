import { NextRequest } from 'next/server'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { deleteUserData } from '@/lib/account'

// The user must type the word, so a stray request or click cannot wipe months
// of project memory.
const DeleteSchema = z.object({ confirm: z.literal('DELETE') })

export async function DELETE(req: NextRequest) {
  const body: unknown = await req.json().catch(() => null)
  if (!DeleteSchema.safeParse(body).success) {
    return Response.json({ error: 'confirmation_required' }, { status: 400 })
  }

  const userId = await resolveUserId()
  // Data first: if removing the sign-in fails, the content is already gone and
  // the user can retry. The reverse order could leave data with no owner.
  const deleted = deleteUserData(userId)

  let accountDeleted = false
  if (process.env.CLERK_SECRET_KEY && userId !== 'dev-local-user') {
    try {
      const { clerkClient } = await import('@clerk/nextjs/server')
      const client = await clerkClient()
      await client.users.deleteUser(userId)
      accountDeleted = true
    } catch {
      return Response.json({ error: 'account_delete_failed', dataDeleted: true, deleted }, { status: 502 })
    }
  }

  return Response.json({ dataDeleted: true, accountDeleted, deleted })
}
