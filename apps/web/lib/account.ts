import { getDb } from './db'

// Every table that holds rows for a user, and the column that names the user.
// tests/account.test.ts fails if a new table with a user_id column is not listed
// here or in KEPT_TABLES, so new features cannot silently skip deletion.
export const USER_TABLES = [
  'user_profiles',
  'sessions',
  'user_settings',
  'doc_chunks',
  'documents',
  'goals',
  'research_plans',
  'room_presence',
  'speech_usage',
  'hosted_usage',
] as const

// Tables with a user_id column that deletion deliberately leaves alone.
// Empty today. A billing table belongs here only if the subscription is
// cancelled before the rows are removed, or the user keeps being charged.
export const KEPT_TABLES: readonly string[] = []

export type DeletedCounts = Record<(typeof USER_TABLES)[number], number>

// Removes everything stored for one user in a single transaction, including
// RAG chunks and their embeddings. Either all of it goes or none of it does.
export function deleteUserData(userId: string): DeletedCounts {
  const db = getDb()
  const counts = {} as DeletedCounts
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const table of USER_TABLES) {
      const res = db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId)
      counts[table] = Number(res.changes)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return counts
}
