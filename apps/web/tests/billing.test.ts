import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Stripe from 'stripe'
import { getDb } from '@/lib/db'
import { applySubscription, getPlan } from '@/lib/billing'
import { consumeHostedMessage } from '@/lib/usage'
import { POST as webhook } from '@/app/api/billing/webhook/route'

const WEBHOOK_SECRET = 'whsec_test_secret'

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake')
  vi.stubEnv('STRIPE_PRICE_ID', 'price_test')
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', WEBHOOK_SECRET)
  vi.stubEnv('HOSTED_DAILY_MESSAGE_LIMIT', '1')
  vi.stubEnv('PRO_DAILY_MESSAGE_LIMIT', '3')
  getDb().exec('DELETE FROM user_plans; DELETE FROM hosted_usage')
})
afterEach(() => vi.unstubAllEnvs())

const sub = (status: Stripe.Subscription.Status, userId: string | null = 'student') =>
  ({
    id: 'sub_1',
    object: 'subscription',
    status,
    customer: 'cus_1',
    metadata: userId ? { userId } : {},
  }) as unknown as Stripe.Subscription

describe('applySubscription', () => {
  it('makes paying users pro and cancelled users free', () => {
    expect(getPlan('student')).toBe('free')
    applySubscription(sub('active'))
    expect(getPlan('student')).toBe('pro')
    applySubscription(sub('canceled'))
    expect(getPlan('student')).toBe('free')
  })

  it('keeps access while Stripe retries a failed renewal', () => {
    applySubscription(sub('past_due'))
    expect(getPlan('student')).toBe('pro')
    applySubscription(sub('unpaid'))
    expect(getPlan('student')).toBe('free')
  })

  it('ignores a late event for a subscription that was already cancelled', () => {
    applySubscription(sub('canceled'))
    applySubscription(sub('active'))
    expect(getPlan('student')).toBe('free')
  })

  it('ignores subscriptions without a user', () => {
    applySubscription(sub('active', null))
    expect(getDb().prepare('SELECT COUNT(*) AS n FROM user_plans').get()).toEqual({ n: 0 })
  })
})

it('gives pro users the higher daily limit', () => {
  const now = new Date('2026-03-01T12:00:00Z')
  applySubscription(sub('active'))
  expect(consumeHostedMessage('student', now)).toMatchObject({ plan: 'pro', limit: 3, remaining: 2 })
  expect(consumeHostedMessage('someone-else', now)).toMatchObject({ plan: 'free', limit: 1 })
})

describe('webhook route', () => {
  const deliver = (payload: string, signature?: string) =>
    webhook(
      new Request('http://test/api/billing/webhook', {
        method: 'POST',
        body: payload,
        headers: signature ? { 'stripe-signature': signature } : {},
      }),
    )
  const event = (status: Stripe.Subscription.Status) =>
    JSON.stringify({ id: 'evt_1', type: 'customer.subscription.updated', data: { object: sub(status) } })
  const sign = (payload: string, secret = WEBHOOK_SECRET) =>
    new Stripe('sk_test_fake').webhooks.generateTestHeaderString({ payload, secret })

  it('upgrades the user on a correctly signed event', async () => {
    const payload = event('active')
    const res = await deliver(payload, sign(payload))
    expect(res.status).toBe(200)
    expect(getPlan('student')).toBe('pro')
  })

  it('rejects unsigned and wrongly signed events', async () => {
    const payload = event('active')
    expect((await deliver(payload)).status).toBe(400)
    expect((await deliver(payload, sign(payload, 'whsec_attacker'))).status).toBe(400)
    expect(getPlan('student')).toBe('free')
  })

  it('is off when billing is not configured', async () => {
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', '')
    const payload = event('active')
    expect((await deliver(payload, sign(payload))).status).toBe(404)
  })
})
