import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '@/lib/db'
import { adjustSpeech, consumeSpeech, getSpeechLimit } from '@/lib/speech-usage'

beforeEach(() => {
  vi.stubEnv('HOSTED_DAILY_TTS_CHARACTERS', '100')
  getDb().exec('DELETE FROM speech_usage')
})
afterEach(() => vi.unstubAllEnvs())

const noon = new Date('2026-03-01T12:00:00Z')

describe('getSpeechLimit', () => {
  it.each(['', 'lots', '-5'])('uses a safe cap when auth is on and the value is "%s"', (v) => {
    vi.stubEnv('CLERK_SECRET_KEY', 'test')
    vi.stubEnv('HOSTED_DAILY_TTS_CHARACTERS', v)
    vi.stubEnv('HOSTED_DAILY_STT_SECONDS', v)
    expect(getSpeechLimit('tts')).toBe(30_000)
    expect(getSpeechLimit('stt')).toBe(900)
  })

  it('is unlimited in local dev without auth', () => {
    vi.stubEnv('CLERK_SECRET_KEY', '')
    vi.stubEnv('HOSTED_DAILY_TTS_CHARACTERS', '')
    expect(getSpeechLimit('tts')).toBeNull()
    expect(consumeSpeech('a', 'tts', 1e9, noon).allowed).toBe(true)
  })
})

describe('consumeSpeech', () => {
  it('blocks a first request larger than the whole allowance', () => {
    expect(consumeSpeech('a', 'tts', 101, noon).allowed).toBe(false)
  })

  it('treats 0 as browser voice only', () => {
    vi.stubEnv('HOSTED_DAILY_TTS_CHARACTERS', '0')
    expect(consumeSpeech('a', 'tts', 1, noon).allowed).toBe(false)
  })

  it('separates users and resets at midnight UTC', () => {
    expect(consumeSpeech('a', 'tts', 100, noon)).toEqual({
      allowed: true,
      remaining: 0,
      resetsAt: '2026-03-02T00:00:00.000Z',
    })
    expect(consumeSpeech('a', 'tts', 1, noon).allowed).toBe(false)
    expect(consumeSpeech('b', 'tts', 1, noon).allowed).toBe(true)
    expect(consumeSpeech('a', 'tts', 1, new Date('2026-03-02T00:00:00Z')).allowed).toBe(true)
  })

  it('never lets a refund go below zero', () => {
    consumeSpeech('a', 'tts', 10, noon)
    adjustSpeech('a', 'tts', -50, noon)
    expect(consumeSpeech('a', 'tts', 100, noon).remaining).toBe(0)
  })
})
