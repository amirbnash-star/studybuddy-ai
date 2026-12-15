import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '@/lib/db'
import { consumeHostedMessage, getHostedLimit, refundHostedMessage } from '@/lib/usage'

beforeEach(() => {
  vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '2')
  getDb().exec('DELETE FROM hosted_usage')
})
afterEach(() => vi.unstubAllEnvs())

const noon = new Date('2026-03-01T12:00:00Z')

describe('getHostedLimit', () => {
  it('reads the configured limit, including 0', () => {
    expect(getHostedLimit()).toBe(2)
    vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '0')
    expect(getHostedLimit()).toBe(0)
  })

  it.each(['', 'lots', '-5', '1.5'])('falls back to a safe cap when auth is on and value is "%s"', (v) => {
    vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', v)
    vi.stubEnv('CLERK_SECRET_KEY', 'test')
    expect(getHostedLimit()).toBe(30)
  })

  it('is unlimited in local dev without auth', () => {
    vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '')
    vi.stubEnv('CLERK_SECRET_KEY', '')
    expect(getHostedLimit()).toBeNull()
  })
})

describe('consumeHostedMessage', () => {
  it('counts down, then blocks', () => {
    expect(consumeHostedMessage('a', noon)).toMatchObject({ allowed: true, remaining: 1 })
    expect(consumeHostedMessage('a', noon)).toMatchObject({ allowed: true, remaining: 0 })
    expect(consumeHostedMessage('a', noon)).toEqual({
      allowed: false,
      plan: 'free',
      limit: 2,
      remaining: 0,
      resetsAt: '2026-03-02T00:00:00.000Z',
    })
  })

  it('keeps users separate and resets at midnight UTC', () => {
    consumeHostedMessage('a', noon)
    consumeHostedMessage('a', noon)
    expect(consumeHostedMessage('b', noon).allowed).toBe(true)
    expect(consumeHostedMessage('a', new Date('2026-03-02T00:00:00Z')).allowed).toBe(true)
  })

  it('blocks the first message when the limit is 0', () => {
    vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '0')
    expect(consumeHostedMessage('a', noon).allowed).toBe(false)
  })

  it('refunds a message, never below zero', () => {
    refundHostedMessage('a', noon)
    consumeHostedMessage('a', noon)
    refundHostedMessage('a', noon)
    refundHostedMessage('a', noon)
    expect(consumeHostedMessage('a', noon).remaining).toBe(1)
  })
})
