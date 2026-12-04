import { auth } from '@clerk/nextjs/server'

// Resolves the current user id. Falls back to a local placeholder when Clerk
// isn't configured, so memory/RAG/settings still work in zero-setup dev.
export async function resolveUserId(): Promise<string> {
  try {
    const { userId } = await auth()
    if (userId) return userId
  } catch {
    // Clerk not configured
  }
  return 'dev-local-user'
}
