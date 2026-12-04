import { NextRequest } from 'next/server'
import OpenAI from 'openai'

export async function POST(req: NextRequest) {
  if (!process.env.OPENAI_API_KEY) {
    return Response.json(
      { error: 'OPENAI_API_KEY is not configured. Add it to apps/web/.env.local.' },
      { status: 503 },
    )
  }

  const formData = await req.formData()
  const file = formData.get('audio')

  if (!(file instanceof File)) {
    return Response.json({ error: 'audio file required' }, { status: 400 })
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

  const transcription = await client.audio.transcriptions.create({
    model: 'whisper-1',
    file,
    language: 'en',
  })

  return Response.json({ text: transcription.text })
}
