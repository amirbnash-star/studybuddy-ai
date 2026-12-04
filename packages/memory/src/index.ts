// Memory Controller — stub for Phase 0.
// Phase 1 will implement:
//   - Session summaries (episodic memory)
//   - User profile document (long-term memory)
//   - Vector search retrieval (pgvector / Qdrant)
// See CLAUDE.md §6 for the full architecture.

export interface SessionSummary {
  sessionId: string
  userId: string
  startedAt: Date
  endedAt: Date
  summary: string
  keyDecisions: string[]
  openQuestions: string[]
  blockers: string[]
}

export interface UserProfile {
  userId: string
  projectContext: Record<string, string>
  learningStyleNotes: string[]
  recurringBlockers: string[]
  goals: Array<{ text: string; status: 'active' | 'done' | 'abandoned' }>
  vocabulary: Record<string, string>
}

// Placeholder — real implementation in Phase 1
export async function saveSessionSummary(_summary: SessionSummary): Promise<void> {
  throw new Error('Memory controller not yet implemented')
}

export async function getUserProfile(_userId: string): Promise<UserProfile | null> {
  return null
}
