import { randomUUID } from 'crypto'
import { getDb } from './db'

export type Horizon = '3-month' | '6-month'

export interface ResearchPlan {
  id: string
  horizon: Horizon
  content: string
  created_at: string
}

export function getLatestPlan(userId: string): ResearchPlan | null {
  const row = getDb()
    .prepare(
      `SELECT id, horizon, content, created_at FROM research_plans
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    )
    .get(userId) as ResearchPlan | undefined
  return row ?? null
}

export function savePlan(userId: string, horizon: Horizon, content: string): ResearchPlan {
  const id = randomUUID()
  const now = new Date().toISOString()
  getDb()
    .prepare(
      `INSERT INTO research_plans (id, user_id, horizon, content, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(id, userId, horizon, content, now)
  return { id, horizon, content, created_at: now }
}

/** Compact one-liner injected into chat so the avatar steers toward the plan. */
export function buildPlanContext(userId: string): string {
  const plan = getLatestPlan(userId)
  if (!plan) return ''
  // First non-empty, non-heading line as the "current focus"
  const firstLine =
    plan.content
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#')) ?? ''
  return [
    '---',
    '## Active research plan',
    `The student has a ${plan.horizon} plan (created ${plan.created_at.slice(0, 10)}). ` +
      `Current focus: ${firstLine}`,
    'Keep advice aligned with this plan. If the conversation drifts far from it for ' +
      'several turns, gently reconnect to the plan.',
  ].join('\n')
}
