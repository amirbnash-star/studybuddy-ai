import { NextRequest } from 'next/server'
import OpenAI from 'openai'
import { z } from 'zod'
import { resolveUserId } from '@/lib/auth'
import { adjustSpeech, consumeSpeech } from '@/lib/speech-usage'

const TTSRequestSchema = z.object({
  text: z.string().min(1).max(4096),
  voice: z
    .enum(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'])
    .optional()
    .default('nova'),
})

export async function POST(req: NextRequest) {
  if (!process.env.OPENAI_API_KEY) {
    return Response.json(
      { error: 'OPENAI_API_KEY is not configured. Add it to apps/web/.env.local.' },
      { status: 503 },
    )
  }

  const parsed = TTSRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'invalid_request' }, { status: 400 })
  const { text, voice } = parsed.data

  const userId = await resolveUserId()
  const startedAt = new Date()
  const quota = consumeSpeech(userId, 'tts', text.length, startedAt)
  if (!quota.allowed) {
    return Response.json(
      { error: 'speech_limit_reached', resetsAt: quota.resetsAt },
      { status: 429 },
    )
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

  let audioBuffer: ArrayBuffer
  try {
    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice,
      input: text,
      response_format: 'mp3',
    })
    audioBuffer = await response.arrayBuffer()
  } catch (err) {
    console.error('[tts] speech generation failed', err)
    adjustSpeech(userId, 'tts', -text.length, startedAt)
    return Response.json({ error: 'Speech generation failed.' }, { status: 502 })
  }

  return new Response(audioBuffer, {
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audioBuffer.byteLength),
    },
  })
}
