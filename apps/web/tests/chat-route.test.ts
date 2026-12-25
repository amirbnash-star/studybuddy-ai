import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { setSettings } from '@/lib/settings'
import { saveSession } from '@/lib/memory'

// Only the provider SDK is faked, so quota, settings and streaming run for real
const sdk = vi.hoisted(() => ({ fail: false, calls: 0, sent: [] as unknown[], system: '' }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      stream: async function* (params: { messages: unknown[]; system: string }) {
        sdk.calls++
        sdk.sent = params.messages
        sdk.system = params.system
        if (sdk.fail) throw new Error('provider down')
        await new Promise((r) => setTimeout(r, 5))
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } }
      },
    }
  },
}))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { POST } from '@/app/api/chat/route'

const post = (body: unknown) =>
  POST(
    new Request('http://test/api/chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }) as NextRequest,
  )
const send = () => post({ messages: [{ role: 'user', content: 'hello' }] })

beforeEach(() => {
  vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '1')
  vi.stubEnv('OPENAI_API_KEY', '')
  getDb().exec('DELETE FROM hosted_usage; DELETE FROM user_settings')
  sdk.fail = false
  sdk.calls = 0
})
afterEach(() => vi.unstubAllEnvs())

it('streams within the limit, then returns 429 without calling the model', async () => {
  const ok = await send()
  expect(ok.status).toBe(200)
  expect(ok.headers.get('X-Hosted-Remaining')).toBe('0')
  expect(await ok.text()).toBe('hi')

  const blocked = await send()
  expect(blocked.status).toBe(429)
  expect(await blocked.json()).toMatchObject({ error: 'hosted_limit_reached', limit: 1 })
  expect(sdk.calls).toBe(1)
})

it('never limits users who bring their own key', async () => {
  setSettings('student', { provider: 'anthropic', model: '', apiKey: 'fake', persona: 'coach' })
  for (let i = 0; i < 3; i++) {
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Hosted-Remaining')).toBeNull()
    await res.text()
  }
})

it('does not charge the student when the provider fails before replying', async () => {
  sdk.fail = true
  await expect((await send()).text()).rejects.toThrow()
  sdk.fail = false
  expect((await send()).status).toBe(200)
})

it('still charges when the student disconnects before the first word', async () => {
  const res = await send()
  await res.body?.cancel()
  await new Promise((r) => setTimeout(r, 20))
  expect((await send()).status).toBe(429)
})

it('rejects an oversized message without charging the quota or calling the model', async () => {
  const res = await post({ messages: [{ role: 'user', content: 'x'.repeat(4_001) }] })
  expect(res.status).toBe(413)
  expect(await res.json()).toMatchObject({ error: 'message_too_long', limit: 4_000 })
  expect(sdk.calls).toBe(0)
  expect((await send()).status).toBe(200) // the one free message is still available
})

it('returns 400 for a malformed request instead of crashing', async () => {
  expect((await post({ messages: 'hello' })).status).toBe(400)
  expect((await post({ messages: [] })).status).toBe(400)
  expect(sdk.calls).toBe(0)
})

it('sends only recent turns of a long call to the model', async () => {
  const messages = Array.from({ length: 101 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn ${i}`,
  }))
  const res = await post({ messages })
  expect(res.status).toBe(200)
  await res.text()
  expect(sdk.sent.length).toBeLessThanOrEqual(40)
  expect(sdk.sent.at(-1)).toMatchObject({ role: 'user', content: 'turn 100' })
})

it('gives the model past sessions without also telling it that it has no memory', async () => {
  saveSession('student', 'Struggled to defend the sampling method', 6)
  try {
    const res = await post({ mode: 'viva', messages: [{ role: 'user', content: 'ready' }] })
    await res.text()
    expect(sdk.system).toContain('Struggled to defend the sampling method')
    expect(sdk.system).toContain('MODE: Mock viva')
    expect(sdk.system).not.toMatch(/don't yet have memory/i)
  } finally {
    getDb().exec('DELETE FROM sessions')
  }
})
