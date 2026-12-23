import { getDb } from './db'

// Every hosted message is paid for by the deployment owner, so a deployment with
// sign-ups must never be uncapped by accident (missing or mistyped setting).
const DEFAULT_LIMIT = 30

export interface HostedQuota {
  allowed: boolean
  /** null = unlimited */
  limit: number | null
  remaining: number | null
  resetsAt: string
}

/**
 * Hosted messages allowed per user per UTC day. 0 = bring-your-own-key only.
 * null = unlimited, used only for local dev without auth.
 */
export function getHostedLimit(): number | null {
  const raw = process.env.HOSTED_DAILY_MESSAGE_LIMIT?.trim()
  if (raw && /^\d+$/.test(raw)) return Number(raw)
  if (!raw && !process.env.CLERK_SECRET_KEY) return null
  return DEFAULT_LIMIT
}

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

/** Counts one hosted message, or reports that the user has none left today. */
export function consumeHostedMessage(userId: string, now = new Date()): HostedQuota {
  const limit = getHostedLimit()
  const resetsAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString()

  if (limit === null) return { allowed: true, limit, remaining: null, resetsAt }
  if (limit === 0) return { allowed: false, limit, remaining: 0, resetsAt }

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
    ? { allowed: true, limit, remaining: limit - row.count, resetsAt }
    : { allowed: false, limit, remaining: 0, resetsAt }
}

/** Gives a message back when the provider failed before replying. */
export function refundHostedMessage(userId: string, now = new Date()): void {
  getDb()
    .prepare('UPDATE hosted_usage SET count = count - 1 WHERE user_id = ? AND day = ? AND count > 0')
    .run(userId, utcDay(now))
}
