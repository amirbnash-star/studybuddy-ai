import { getDb } from './db'

interface SessionRow {
  created_at: string
  message_count: number
}

/**
 * Derives pace/overwork signals from the sessions table (zero LLM cost) and
 * returns a guidance block. Empty when there is too little history to judge.
 */
export function buildWellbeingContext(userId: string): string {
  const rows = getDb()
    .prepare(
      `SELECT created_at, message_count FROM sessions
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId) as unknown as SessionRow[]

  if (rows.length < 3) return ''

  const now = Date.now()
  const dayMs = 86_400_000

  const last7d = rows.filter((r) => now - Date.parse(r.created_at) < 7 * dayMs)
  const lateNight = rows.filter((r) => {
    const h = new Date(r.created_at).getHours()
    return h >= 23 || h < 5
  }).length
  const longSessions = rows.filter((r) => r.message_count >= 40).length

  // Longest gap (days) within the recent window — proxy for stop/start churn
  let maxGapDays = 0
  for (let i = 0; i < rows.length - 1; i++) {
    const gap = (Date.parse(rows[i].created_at) - Date.parse(rows[i + 1].created_at)) / dayMs
    if (gap > maxGapDays) maxGapDays = gap
  }

  const signals: string[] = []
  if (last7d.length >= 12)
    signals.push('very high session frequency this week (possible overwork)')
  if (lateNight >= 3)
    signals.push('a pattern of late-night / early-morning sessions (sleep disruption)')
  if (longSessions >= 3)
    signals.push('several very long sessions without breaks')
  if (maxGapDays >= 14)
    signals.push('a long stretch with no sessions (possible avoidance or a needed break)')

  if (signals.length === 0) return ''

  return [
    '---',
    '## Wellbeing signals (private — for your judgement, do not recite as data)',
    `Observed: ${signals.join('; ')}.`,
    'If it fits naturally, make ONE caring, non-preachy check-in about pace, sleep, ' +
      'breaks, or burnout this session. A 20-20-20 eye break or an end-of-day shutdown ' +
      'ritual is a good concrete suggestion. Do not nag or repeat it.',
  ].join('\n')
}
