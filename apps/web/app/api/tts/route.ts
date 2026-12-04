import { NextRequest } from 'next/server'
import OpenAI from 'openai'
import { z } from 'zod'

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

  const body = await req.json()
  const { text, voice } = TTSRequestSchema.parse(body)

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

  const response = await client.audio.speech.create({
    model: 'tts-1',
    voice,
    input: text,
    response_format: 'mp3',
  })

  const audioBuffer = await response.arrayBuffer()

  return new Response(audioBuffer, {
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audioBuffer.byteLength),
    },
  })
}
