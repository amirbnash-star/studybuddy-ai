import { NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { getLastViva, getProfile, setProfile, saveSession } from '@/lib/memory'
import { buildNotesPrompt } from '@/lib/mode'

const BodySchema = z.object({
  messages: z.array(
    z.object({ role: z.enum(['user', 'assistant']), content: z.string() }),
  ),
  mode: z.enum(['study', 'viva']).default('study'),
})

// Use the cheapest model for background tasks — cost is on us, not the user
const SUMMARY_MODEL = 'claude-haiku-4-5-20251001'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  let userId: string | null = null
  try {
    const session = await auth()
    userId = session.userId
  } catch {
    // Clerk not configured
  }
  // In dev without auth, store under a local placeholder so memory still works
  const effectiveUserId = userId ?? 'dev-local-user'
  if (!userId && process.env.CLERK_SECRET_KEY) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json()
  const { messages, mode } = BodySchema.parse(body)

  // Not worth summarising very short exchanges
  if (messages.length < 4) return Response.json({ ok: true, skipped: true })

  const transcript = messages
    .map((m) => `${m.role === 'user' ? 'Student' : 'StudyBuddy'}: ${m.content}`)
    .join('\n\n')

  // ── 1. Generate session summary ───────────────────────────────────────────
  // Each viva's notes include what is still unfixed from the one before, so the
  // latest notes are always the full list and older ones never need re-reading.
  const lastViva = mode === 'viva' ? getLastViva(effectiveUserId) : null
  const previousNotes = lastViva ? `Notes from the previous mock viva:\n\n${lastViva}\n\n` : ''

  const summaryRes = await client.messages.create({
    model: SUMMARY_MODEL,
    max_tokens: mode === 'viva' ? 500 : 300,
    system: buildNotesPrompt(mode),
    messages: [{ role: 'user', content: `${previousNotes}Session transcript:\n\n${transcript}` }],
  })

  const rawSummary =
    summaryRes.content[0].type === 'text' ? summaryRes.content[0].text : ''

  // Saving empty notes would replace the student's list of weak answers with nothing
  if (mode === 'viva' && !rawSummary.trim()) return Response.json({ ok: true, skipped: true })

  // Prefix with date so the LLM has temporal context
  const date = new Date().toISOString().slice(0, 10)
  const summary = `### ${mode === 'viva' ? 'Mock viva' : 'Session'} — ${date} (${messages.length} messages)\n${rawSummary}`

  saveSession(effectiveUserId, summary, messages.length, mode)

  // ── 2. Update user profile ────────────────────────────────────────────────
  const existingProfile = getProfile(effectiveUserId)

  // The **Learning style** section must end with a line:
  //   `STYLE DIRECTIVE: <imperative instruction>`
  // e.g. "STYLE DIRECTIVE: Use Socratic questioning; avoid giving direct answers first."
  // This is injected verbatim into future system prompts (Phase 2.2 adaptation).
  const styleRule =
    'The **Learning style** section MUST end with one line beginning ' +
    '"STYLE DIRECTIVE: " followed by a concrete imperative instruction telling a tutor ' +
    'how to teach this student (e.g. Socratic vs. direct answers, examples-first vs. ' +
    'theory-first, terse vs. verbose, how blunt feedback should be). Infer it from ' +
    'observed behaviour; if there is not enough signal yet, write ' +
    '"STYLE DIRECTIVE: Not enough signal yet — ask the student how they learn best."'

  const profilePrompt = existingProfile
    ? `You are updating a PhD student's profile.\n\nCurrent profile:\n${existingProfile}\n\nLatest session summary:\n${summary}\n\nUpdate the profile with new information learned. Keep existing facts. ${styleRule} Use markdown. Be concise (under 300 words). Output only the updated profile.`
    : `You are creating a PhD student's profile from their first study session.\n\nSession summary:\n${summary}\n\nCreate a profile using these sections: **Project**, **Current phase**, **Goals**, **Recurring blockers**, **Learning style**. ${styleRule} Use [unknown] for anything not yet clear. Output only the profile markdown.`

  // The notes are already saved, so a failure here must not make the client retry
  // and store the same session twice. The profile catches up after the next one.
  try {
    const profileRes = await client.messages.create({
      model: SUMMARY_MODEL,
      max_tokens: 400,
      messages: [{ role: 'user', content: profilePrompt }],
    })

    const updatedProfile =
      profileRes.content[0].type === 'text' ? profileRes.content[0].text : existingProfile

    if (updatedProfile) setProfile(effectiveUserId, updatedProfile)
  } catch (err) {
    console.error('[summarize] profile update failed', err)
  }

  return Response.json({ ok: true })
}
