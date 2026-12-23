import { getDb } from './db'
import { utcDay } from './usage'

// Speech always runs on the deployment's OpenAI key, even for students who bring
// their own chat key, so it has its own daily allowance instead of sharing the
// message cap. Units are what OpenAI bills: characters spoken, seconds heard.
export type SpeechKind = 'tts' | 'stt'

const LIMITS = {
  // About 30 replies of 800 characters, plus headroom
  tts: { env: 'HOSTED_DAILY_TTS_CHARACTERS', fallback: 30_000 },
  // 30 questions of 30 seconds
  stt: { env: 'HOSTED_DAILY_STT_SECONDS', fallback: 900 },
} as const

export interface SpeechQuota {
  allowed: boolean
  /** null = unlimited */
  remaining: number | null
  resetsAt: string
}

/** Daily allowance per user. 0 = browser voice only. null = unlimited (local dev). */
export function getSpeechLimit(kind: SpeechKind): number | null {
  const { env, fallback } = LIMITS[kind]
  const raw = process.env[env]?.trim()
  if (raw && /^\d+$/.test(raw)) return Number(raw)
  if (!raw && !process.env.CLERK_SECRET_KEY) return null
  return fallback
}

/** Reserves `amount` units, or reports that they don't fit in today's allowance. */
export function consumeSpeech(
  userId: string,
  kind: SpeechKind,
  amount: number,
  now = new Date(),
): SpeechQuota {
  const limit = getSpeechLimit(kind)
  const resetsAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString()
  if (limit === null) return { allowed: true, remaining: null, resetsAt }

  // One statement, so parallel requests can't pass the limit together. The SELECT's
  // WHERE covers the first request of the day, the UPDATE's covers the rest.
  const row = getDb()
    .prepare(`
      INSERT INTO speech_usage (user_id, day, kind, amount)
      SELECT $user, $day, $kind, $amount WHERE $amount <= $limit
      ON CONFLICT (user_id, day, kind) DO UPDATE SET amount = amount + excluded.amount
        WHERE amount + excluded.amount <= $limit
      RETURNING amount
    `)
    .get({ $user: userId, $day: utcDay(now), $kind: kind, $amount: amount, $limit: limit }) as
    | { amount: number }
    | undefined

  return row
    ? { allowed: true, remaining: limit - row.amount, resetsAt }
    : { allowed: false, remaining: 0, resetsAt }
}

/** Corrects a reservation: negative to refund, positive when the clip ran longer. */
export function adjustSpeech(
  userId: string,
  kind: SpeechKind,
  delta: number,
  now = new Date(),
): void {
  getDb()
    .prepare(
      'UPDATE speech_usage SET amount = MAX(0, amount + ?) WHERE user_id = ? AND day = ? AND kind = ?',
    )
    .run(delta, userId, utcDay(now), kind)
}
