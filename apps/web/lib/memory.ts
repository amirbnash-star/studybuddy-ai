import { randomUUID } from 'crypto'
import { getDb } from './db'
import type { CallMode } from './mode'

// ── User profile ──────────────────────────────────────────────────────────────

export function getProfile(userId: string): string {
  const row = getDb()
    .prepare('SELECT content FROM user_profiles WHERE user_id = ?')
    .get(userId) as { content: string } | undefined
  return row?.content ?? ''
}

export function setProfile(userId: string, content: string): void {
  getDb()
    .prepare(`
      INSERT INTO user_profiles (user_id, content, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at
    `)
    .run(userId, content, new Date().toISOString())
}

// ── Session summaries ─────────────────────────────────────────────────────────

export function saveSession(
  userId: string,
  summary: string,
  messageCount: number,
  mode: CallMode = 'study',
): void {
  getDb()
    .prepare(`
      INSERT INTO sessions (id, user_id, summary, message_count, created_at, mode)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(randomUUID(), userId, summary, messageCount, new Date().toISOString(), mode)
}

/** Notes from the student's latest mock viva, or null if they have not done one. */
export function getLastViva(userId: string): string | null {
  return getLastVivaSession(userId)?.summary ?? null
}

export function getLastVivaSession(userId: string): { summary: string; created_at: string } | null {
  const row = getDb()
    .prepare(`
      SELECT summary, created_at FROM sessions
      WHERE user_id = ? AND mode = 'viva'
      ORDER BY created_at DESC
      LIMIT 1
    `)
    .get(userId) as { summary: string; created_at: string } | undefined
  return row ?? null
}

export function getRecentSessions(userId: string, limit = 5): string[] {
  const rows = getDb()
    .prepare(`
      SELECT summary FROM sessions
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `)
    .all(userId, limit) as { summary: string }[]
  return rows.map((r) => r.summary)
}

// ── Context builder ───────────────────────────────────────────────────────────

/** Builds the memory block injected after the base system prompt. */
export function buildMemoryContext(userId: string): string {
  const profile = getProfile(userId)
  const sessions = getRecentSessions(userId, 5)

  if (!profile && sessions.length === 0) return ''

  const parts: string[] = ['---', '## Your memory of this student', '']

  if (profile) {
    parts.push('### Profile', profile, '')
  }

  if (sessions.length > 0) {
    parts.push('### Recent sessions (newest first)')
    for (const s of sessions) parts.push(s, '')
  }

  parts.push(
    '---',
    'Use this context to personalise your responses. Never invent facts not present ' +
      'above. If the profile contains a line starting "STYLE DIRECTIVE:", treat it as a ' +
      'binding instruction on HOW to teach this student and follow it in every reply.',
  )

  return parts.join('\n')
}
