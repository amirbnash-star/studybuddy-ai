import { NextRequest } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { getProfile, getRecentSessions } from '@/lib/memory'
import { listGoals } from '@/lib/goals'
import { getLatestPlan, savePlan, type Horizon } from '@/lib/plan'

// Plan generation is infrequent + billed to the platform (CLAUDE.md §4 rule 3)
const PLAN_MODEL = process.env.STUDYBUDDY_MODEL ?? 'claude-sonnet-4-6'
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const GenerateSchema = z.object({ horizon: z.enum(['3-month', '6-month']) })

export async function GET() {
  const userId = await resolveUserId()
  return Response.json({ plan: getLatestPlan(userId) })
}

export async function POST(req: NextRequest) {
  const userId = await resolveUserId()
  const { horizon } = GenerateSchema.parse(await req.json())

  const profile = getProfile(userId) || '[no profile yet]'
  const goals = listGoals(userId)
    .filter((g) => g.status === 'active')
    .map((g) => `- ${g.title}${g.due_date ? ` (due ${g.due_date})` : ''}`)
    .join('\n') || '[no goals set]'
  const sessions = getRecentSessions(userId, 3).join('\n\n') || '[no sessions yet]'

  const today = new Date().toISOString().slice(0, 10)
  const prompt =
    `Today is ${today}. Create a realistic ${horizon} research plan for this PhD ` +
    `student.\n\n## Profile\n${profile}\n\n## Active goals\n${goals}\n\n` +
    `## Recent sessions\n${sessions}\n\n` +
    `Output markdown only. Structure: a one-line objective, then milestones with ` +
    `target dates (anchored to today), each with 2–4 concrete tasks, then a "Risks ` +
    `& mitigations" section. Be specific to THIS project; do not pad. Under 500 words.`

  const res = await client.messages.create({
    model: PLAN_MODEL,
    max_tokens: 1200,
    messages: [{ role: 'user', content: prompt }],
  })

  const content = res.content[0]?.type === 'text' ? res.content[0].text : ''
  if (!content.trim()) {
    return Response.json({ error: 'Plan generation failed' }, { status: 502 })
  }

  const plan = savePlan(userId, horizon as Horizon, content)
  return Response.json({ plan })
}
