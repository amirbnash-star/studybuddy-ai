import { NextRequest } from 'next/server'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { getDb } from '@/lib/db'

// Presence-based co-working: heartbeat upserts the row; roster = rows seen
// in the last 35s. True multi-peer video/avatar sync needs the deferred
// realtime server (CLAUDE.md §3) — documented as a scope choice.
const PRESENT_WINDOW_MS = 35_000

const Schema = z.object({
  code: z.string().min(1).max(40),
  display: z.string().min(1).max(40),
  leaving: z.boolean().optional(),
})

interface PresenceRow {
  user_id: string
  display: string
  last_seen: string
}

export async function POST(req: NextRequest) {
  const userId = await resolveUserId()
  const { code, display, leaving } = Schema.parse(await req.json())
  const db = getDb()
  const now = Date.now()

  if (leaving) {
    db.prepare('DELETE FROM room_presence WHERE room_code = ? AND user_id = ?').run(
      code,
      userId,
    )
    return Response.json({ ok: true, members: [] })
  }

  db.prepare(`
    INSERT INTO room_presence (room_code, user_id, display, last_seen)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (room_code, user_id) DO UPDATE SET
      display = excluded.display, last_seen = excluded.last_seen
  `).run(code, userId, display, new Date(now).toISOString())

  const rows = db
    .prepare('SELECT user_id, display, last_seen FROM room_presence WHERE room_code = ?')
    .all(code) as unknown as PresenceRow[]

  const members = rows
    .filter((r) => now - Date.parse(r.last_seen) < PRESENT_WINDOW_MS)
    .map((r) => ({ display: r.display, isYou: r.user_id === userId }))

  return Response.json({ ok: true, members })
}
