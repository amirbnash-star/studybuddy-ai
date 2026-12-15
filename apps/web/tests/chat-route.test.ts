import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { setSettings } from '@/lib/settings'

// Only the provider SDK is faked, so quota, settings and streaming run for real
const sdk = vi.hoisted(() => ({ fail: false, calls: 0 }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      stream: async function* () {
        sdk.calls++
        if (sdk.fail) throw new Error('provider down')
        await new Promise((r) => setTimeout(r, 5))
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } }
      },
    }
  },
}))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { POST } from '@/app/api/chat/route'

const send = () =>
  POST(
    new Request('http://test/api/chat', {
      method: 'POST',
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] }),
    }) as NextRequest,
  )

beforeEach(() => {
  vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '1')
  vi.stubEnv('OPENAI_API_KEY', '')
  getDb().exec('DELETE FROM hosted_usage; DELETE FROM user_settings')
  vi.stubEnv('STRIPE_SECRET_KEY', '')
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

it('offers an upgrade at the limit only when billing is configured', async () => {
  await (await send()).text()
  expect(await (await send()).json()).toMatchObject({ canUpgrade: false })

  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake')
  vi.stubEnv('STRIPE_PRICE_ID', 'price_test')
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test')
  expect(await (await send()).json()).toMatchObject({ canUpgrade: true })
})
