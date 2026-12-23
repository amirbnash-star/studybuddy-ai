import { NextRequest } from 'next/server'
import OpenAI from 'openai'
import { resolveUserId } from '@/lib/auth'
import { adjustSpeech, consumeSpeech } from '@/lib/speech-usage'

// Several minutes of speech at the bitrate browsers record
const MAX_BYTES = 5 * 1024 * 1024
// Clip length is only known after transcription, so reserve a typical question
// first and settle to the real length afterwards.
const RESERVED_SECONDS = 30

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
  if (file.size > MAX_BYTES) {
    return Response.json(
      { error: 'That recording is too long. Try a shorter one.' },
      { status: 413 },
    )
  }

  const userId = await resolveUserId()
  const startedAt = new Date()
  const quota = consumeSpeech(userId, 'stt', RESERVED_SECONDS, startedAt)
  if (!quota.allowed) {
    return Response.json(
      { error: 'speech_limit_reached', resetsAt: quota.resetsAt },
      { status: 429 },
    )
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

  let transcription: OpenAI.Audio.TranscriptionVerbose
  try {
    transcription = await client.audio.transcriptions.create({
      model: 'whisper-1',
      file,
      language: 'en',
      response_format: 'verbose_json', // includes the clip's duration
    })
  } catch (err) {
    console.error('[transcribe] transcription failed', err)
    adjustSpeech(userId, 'stt', -RESERVED_SECONDS, startedAt)
    return Response.json({ error: 'Transcription failed. Please try again.' }, { status: 502 })
  }

  // The API has returned duration as a string as well as a number
  const duration = Number(transcription.duration)
  const seconds = duration > 0 ? Math.ceil(duration) : RESERVED_SECONDS
  adjustSpeech(userId, 'stt', seconds - RESERVED_SECONDS, startedAt)

  // Lets the client switch before the next clip, so no recording is thrown away
  const limitReached =
    quota.remaining !== null && quota.remaining + RESERVED_SECONDS - seconds < RESERVED_SECONDS

  return Response.json({ text: transcription.text, limitReached })
}
