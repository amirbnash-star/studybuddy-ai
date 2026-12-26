import { NextRequest } from 'next/server'
import { z } from 'zod'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { resolveUserId } from '@/lib/auth'
import { buildMemoryContext, getLastViva } from '@/lib/memory'
import { buildRagContext } from '@/lib/rag'
import { buildGoalsContext } from '@/lib/goals'
import { buildPersonaBlock } from '@/lib/persona'
import { buildVivaBlock } from '@/lib/mode'
import { buildPlanContext } from '@/lib/plan'
import { buildWellbeingContext } from '@/lib/wellbeing'
import { getSettings } from '@/lib/settings'
import { streamChat } from '@/lib/llm'
import { consumeHostedMessage, refundHostedMessage } from '@/lib/usage'
import { findOversize, trimHistory } from '@/lib/chat-limits'

const ChatRequestSchema = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })),
  // Optional screen-share frame (data URL) — Phase 2.4
  image: z.string().startsWith('data:image/').optional(),
  // Conversation mode — Phase 3.1
  mode: z.enum(['study', 'viva']).default('study'),
})

let baseSystemPrompt: string | null = null
async function getBasePrompt(): Promise<string> {
  if (baseSystemPrompt) return baseSystemPrompt
  const promptPath = join(process.cwd(), '../../packages/llm-router/prompts/study-partner.md')
  try {
    baseSystemPrompt = await readFile(promptPath, 'utf-8')
  } catch {
    baseSystemPrompt =
      'You are StudyBuddy, a helpful AI research supervisor for PhD students. Keep responses concise and conversational.'
  }
  return baseSystemPrompt
}

export async function POST(req: NextRequest) {
  const parsed = ChatRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'invalid_request' }, { status: 400 })
  const { image, mode } = parsed.data

  // Rejected before the quota is charged, so an oversized request costs the student nothing
  const oversize = findOversize(parsed.data.messages, image)
  if (oversize) return Response.json(oversize, { status: 413 })
  const messages = trimHistory(parsed.data.messages)
  if (messages.length === 0) return Response.json({ error: 'invalid_request' }, { status: 400 })

  const userId = await resolveUserId()
  const settings = getSettings(userId)

  // Checked before any paid work (embeddings, LLM). BYOK users are never limited.
  const startedAt = new Date()
  const quota = settings.provider === 'hosted' ? consumeHostedMessage(userId, startedAt) : null
  if (quota && !quota.allowed) {
    return Response.json(
      { error: 'hosted_limit_reached', limit: quota.limit, resetsAt: quota.resetsAt },
      { status: 429 },
    )
  }

  // Retrieve library excerpts relevant to the latest user turn
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''

  const [memoryBlock, ragBlock, base] = await Promise.all([
    Promise.resolve(buildMemoryContext(userId)),
    buildRagContext(userId, lastUserMsg),
    getBasePrompt(),
  ])

  // In viva mode the examiner stance replaces the supportive persona
  const stanceBlock =
    mode === 'viva' ? buildVivaBlock(getLastViva(userId)) : buildPersonaBlock(settings.persona)
  const goalsBlock = mode === 'viva' ? '' : buildGoalsContext(userId)
  const planBlock = mode === 'viva' ? '' : buildPlanContext(userId)
  const wellbeingBlock = mode === 'viva' ? '' : buildWellbeingContext(userId)

  const screenBlock = image
    ? '---\n## Screen share\nThe image attached to the latest message is a live ' +
      "screenshot of the student's screen (their draft, code, or paper). Reference " +
      'what you actually see; if it is unreadable, say so rather than guessing.'
    : ''

  // Order: base → stance → goals → plan → wellbeing → memory → library → screen
  const system = [
    base,
    stanceBlock,
    goalsBlock,
    planBlock,
    wellbeingBlock,
    memoryBlock,
    ragBlock,
    screenBlock,
  ]
    .filter(Boolean)
    .join('\n\n')

  const stream = streamChat({
    provider: settings.provider,
    apiKey: settings.apiKey,
    model: settings.model,
    system,
    messages,
    image,
    onHostedFailure: () => refundHostedMessage(userId, startedAt),
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      ...(quota && quota.remaining !== null
        ? { 'X-Hosted-Remaining': String(quota.remaining) }
        : {}),
    },
  })
}
