import { NextRequest } from 'next/server'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { getSettings, setSettings } from '@/lib/settings'

const SaveSchema = z.object({
  provider: z.enum(['hosted', 'anthropic', 'openai']),
  model: z.string().max(100).default(''),
  // Empty string = keep existing key
  apiKey: z.string().max(400).default(''),
  persona: z.enum(['supervisor', 'coach', 'peer']).default('coach'),
})

export async function GET() {
  const userId = await resolveUserId()
  const s = getSettings(userId)
  // Never return the key itself — only whether one is stored
  return Response.json({
    provider: s.provider,
    model: s.model,
    hasKey: s.apiKey.length > 0,
    persona: s.persona,
  })
}

export async function POST(req: NextRequest) {
  const userId = await resolveUserId()
  const body = await req.json()
  const parsed = SaveSchema.parse(body)

  setSettings(userId, parsed)

  const s = getSettings(userId)
  return Response.json({
    provider: s.provider,
    model: s.model,
    hasKey: s.apiKey.length > 0,
    persona: s.persona,
  })
}
