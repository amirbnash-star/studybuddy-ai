import { getDb } from './db'
import { getPlan, type Plan } from './billing'

// Every hosted message is paid for by the deployment owner, so a deployment with
// sign-ups must never be uncapped by accident (missing or mistyped setting).
const DEFAULT_LIMIT = 30
// Placeholder until the price is set; override with PRO_DAILY_MESSAGE_LIMIT.
const PRO_DEFAULT_LIMIT = 100

export interface HostedQuota {
  allowed: boolean
  plan: Plan
  /** null = unlimited */
  limit: number | null
  remaining: number | null
  resetsAt: string
}

/**
 * Hosted messages allowed per user per UTC day. 0 = bring-your-own-key only.
 * null = unlimited, used only for local dev without auth.
 */
export function getHostedLimit(plan: Plan = 'free'): number | null {
  const name = plan === 'pro' ? 'PRO_DAILY_MESSAGE_LIMIT' : 'HOSTED_DAILY_MESSAGE_LIMIT'
  const raw = process.env[name]?.trim()
  if (raw && /^\d+$/.test(raw)) return Number(raw)
  if (!raw && !process.env.CLERK_SECRET_KEY) return null
  return plan === 'pro' ? PRO_DEFAULT_LIMIT : DEFAULT_LIMIT
}

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

/** Counts one hosted message, or reports that the user has none left today. */
export function consumeHostedMessage(userId: string, now = new Date()): HostedQuota {
  const plan = getPlan(userId)
  const limit = getHostedLimit(plan)
  const resetsAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString()

  if (limit === null) return { allowed: true, plan, limit, remaining: null, resetsAt }
  if (limit === 0) return { allowed: false, plan, limit, remaining: 0, resetsAt }

  // Check and increment in one statement so parallel requests can't pass the limit.
  // No row comes back when the WHERE clause rejects the update.
  const row = getDb()
    .prepare(`
      INSERT INTO hosted_usage (user_id, day, count) VALUES (?, ?, 1)
      ON CONFLICT (user_id, day) DO UPDATE SET count = count + 1 WHERE count < ?
      RETURNING count
    `)
    .get(userId, utcDay(now), limit) as { count: number } | undefined

  return row
    ? { allowed: true, plan, limit, remaining: limit - row.count, resetsAt }
    : { allowed: false, plan, limit, remaining: 0, resetsAt }
}

/** Gives a message back when the provider failed before replying. */
export function refundHostedMessage(userId: string, now = new Date()): void {
  getDb()
    .prepare('UPDATE hosted_usage SET count = count - 1 WHERE user_id = ? AND day = ? AND count > 0')
    .run(userId, utcDay(now))
}
