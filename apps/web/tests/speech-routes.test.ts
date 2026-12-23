import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'

// Only the provider SDK is faked, so the allowance and the routes run for real
const sdk = vi.hoisted(() => ({ fail: false, speech: 0, transcribe: 0, duration: 40 as unknown }))
vi.mock('openai', () => ({
  default: class {
    audio = {
      speech: {
        create: async () => {
          sdk.speech++
          if (sdk.fail) throw new Error('provider down')
          return new Response('mp3')
        },
      },
      transcriptions: {
        create: async () => {
          sdk.transcribe++
          if (sdk.fail) throw new Error('provider down')
          return { text: 'hello', duration: sdk.duration }
        },
      },
    }
  },
}))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { POST as tts } from '@/app/api/tts/route'
import { POST as transcribe } from '@/app/api/transcribe/route'

const say = (text: unknown) =>
  tts(new Request('http://test/api/tts', { method: 'POST', body: JSON.stringify({ text }) }) as NextRequest)

const hear = (bytes = 10) => {
  const form = new FormData()
  form.append('audio', new File([new Uint8Array(bytes)], 'a.webm', { type: 'audio/webm' }))
  return transcribe(new Request('http://test/api/transcribe', { method: 'POST', body: form }) as NextRequest)
}

const used = (kind: string) =>
  (getDb().prepare('SELECT amount FROM speech_usage WHERE kind = ?').get(kind) as
    | { amount: number }
    | undefined)?.amount

beforeEach(() => {
  vi.stubEnv('OPENAI_API_KEY', 'fake')
  vi.stubEnv('HOSTED_DAILY_TTS_CHARACTERS', '10')
  vi.stubEnv('HOSTED_DAILY_STT_SECONDS', '100')
  getDb().exec('DELETE FROM speech_usage')
  Object.assign(sdk, { fail: false, speech: 0, transcribe: 0, duration: 40 })
})
afterEach(() => vi.unstubAllEnvs())

it('speaks within the character allowance, then returns 429 without calling OpenAI', async () => {
  expect((await say('12345678')).status).toBe(200)
  const blocked = await say('123')
  expect(blocked.status).toBe(429)
  expect(await blocked.json()).toMatchObject({ error: 'speech_limit_reached' })
  expect(sdk.speech).toBe(1)
  expect((await say('12')).status).toBe(200) // a refused reply costs nothing
})

it('gives characters back when speech generation fails', async () => {
  sdk.fail = true
  expect((await say('12345678')).status).toBe(502)
  expect(used('tts')).toBe(0)
})

it('rejects malformed speech requests with 400', async () => {
  expect((await say('')).status).toBe(400)
  expect(sdk.speech).toBe(0)
})

it('charges the real clip length and says when the next clip will not fit', async () => {
  const first = await hear()
  expect(await first.json()).toEqual({ text: 'hello', limitReached: false })
  expect(used('stt')).toBe(40)
  expect(await (await hear()).json()).toMatchObject({ limitReached: true })
  const blocked = await hear()
  expect(blocked.status).toBe(429)
  expect(await blocked.json()).toMatchObject({ error: 'speech_limit_reached' })
  expect(sdk.transcribe).toBe(2)
})

it('keeps the reserved seconds when OpenAI reports no usable duration', async () => {
  sdk.duration = undefined
  expect((await hear()).status).toBe(200)
  expect(used('stt')).toBe(30)
})

it('gives seconds back when transcription fails', async () => {
  sdk.fail = true
  expect((await hear()).status).toBe(502)
  expect(used('stt')).toBe(0)
})

it('rejects oversized clips before charging', async () => {
  expect((await hear(5 * 1024 * 1024 + 1)).status).toBe(413)
  expect(used('stt')).toBeUndefined()
  expect(sdk.transcribe).toBe(0)
})
