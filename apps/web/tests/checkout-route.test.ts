import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'

// Only the network call to Stripe is faked
const created = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('stripe', () => ({
  default: class {
    checkout = {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          created.push(params)
          return { url: 'https://checkout.stripe.com/c/pay/cs_test_1' }
        },
      },
    }
  },
}))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { POST } from '@/app/api/billing/checkout/route'

const checkout = () =>
  POST(new Request('http://app.test/api/billing/checkout', { method: 'POST' }) as unknown as NextRequest)

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake')
  vi.stubEnv('STRIPE_PRICE_ID', 'price_test')
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test')
  vi.stubEnv('APP_URL', 'https://app.test')
  created.length = 0
  getDb().exec('DELETE FROM user_plans')
})
afterEach(() => vi.unstubAllEnvs())

it('creates a subscription checkout tagged with the user', async () => {
  const res = await checkout()
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' })
  expect(created[0]).toMatchObject({
    mode: 'subscription',
    line_items: [{ price: 'price_test', quantity: 1 }],
    client_reference_id: 'student',
    subscription_data: { metadata: { userId: 'student' } },
    success_url: 'https://app.test/call?upgraded=1',
  })
})

it('reuses the Stripe customer of a returning subscriber', async () => {
  getDb()
    .prepare(`INSERT INTO user_plans (user_id, plan, stripe_customer_id) VALUES ('student', 'free', 'cus_9')`)
    .run()
  await checkout()
  expect(created[0]).toMatchObject({ customer: 'cus_9' })
})

it('returns 404 when billing is not configured', async () => {
  vi.stubEnv('STRIPE_PRICE_ID', '')
  expect((await checkout()).status).toBe(404)
  expect(created).toHaveLength(0)
})
