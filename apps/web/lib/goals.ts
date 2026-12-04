import { randomUUID } from 'crypto'
import { getDb } from './db'

export type GoalStatus = 'active' | 'done' | 'abandoned'

export interface Goal {
  id: string
  title: string
  detail: string
  due_date: string | null
  status: GoalStatus
  created_at: string
  completed_at: string | null
}

export function listGoals(userId: string): Goal[] {
  return getDb()
    .prepare(
      `SELECT id, title, detail, due_date, status, created_at, completed_at
       FROM goals WHERE user_id = ?
       ORDER BY (status = 'active') DESC, due_date IS NULL, due_date ASC, created_at DESC`,
    )
    .all(userId) as unknown as Goal[]
}

export function createGoal(
  userId: string,
  input: { title: string; detail?: string; due_date?: string | null },
): Goal {
  const id = randomUUID()
  const now = new Date().toISOString()
  getDb()
    .prepare(
      `INSERT INTO goals (id, user_id, title, detail, due_date, status, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, NULL)`,
    )
    .run(id, userId, input.title, input.detail ?? '', input.due_date || null, now)
  return {
    id,
    title: input.title,
    detail: input.detail ?? '',
    due_date: input.due_date || null,
    status: 'active',
    created_at: now,
    completed_at: null,
  }
}

export function updateGoalStatus(
  userId: string,
  id: string,
  status: GoalStatus,
): void {
  const completedAt = status === 'done' ? new Date().toISOString() : null
  getDb()
    .prepare(
      `UPDATE goals SET status = ?, completed_at = ? WHERE id = ? AND user_id = ?`,
    )
    .run(status, completedAt, id, userId)
}

export function deleteGoal(userId: string, id: string): void {
  getDb().prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(id, userId)
}

/** System-prompt block so the avatar can nudge on goals and deadlines. */
export function buildGoalsContext(userId: string): string {
  const active = listGoals(userId).filter((g) => g.status === 'active')
  if (active.length === 0) return ''

  const today = new Date().toISOString().slice(0, 10)
  const lines = active.map((g) => {
    let when = ''
    if (g.due_date) {
      const overdue = g.due_date < today
      when = overdue ? ` — OVERDUE (was due ${g.due_date})` : ` — due ${g.due_date}`
    }
    return `- ${g.title}${when}${g.detail ? `: ${g.detail}` : ''}`
  })

  return [
    '---',
    "## The student's active goals & milestones",
    ...lines,
    '',
    `Today is ${today}. Proactively check in on these. If something is overdue or due ` +
      'soon, gently raise it. Celebrate progress. Do not nag relentlessly — one ' +
      'accountability nudge per session is enough unless the student wants more.',
  ].join('\n')
}
