import Stripe from 'stripe'
import { getDb } from './db'

export type Plan = 'free' | 'pro'

// Stripe statuses that still mean "paid up". past_due keeps access while Stripe
// retries the card, so a failed renewal doesn't cut a student off mid-week.
const PAID_STATUSES = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due'])

/** Billing turns on only when all three settings exist; otherwise the app stays free-only. */
export function isBillingEnabled(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID && process.env.STRIPE_WEBHOOK_SECRET,
  )
}

let _stripe: Stripe | null = null
export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY is not set')
  _stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY)
  return _stripe
}

interface PlanRow {
  plan: Plan
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  subscription_status: string | null
}

function getRow(userId: string): PlanRow | undefined {
  return getDb()
    .prepare(
      'SELECT plan, stripe_customer_id, stripe_subscription_id, subscription_status FROM user_plans WHERE user_id = ?',
    )
    .get(userId) as PlanRow | undefined
}

export function getPlan(userId: string): Plan {
  return getRow(userId)?.plan ?? 'free'
}

export function getStripeCustomerId(userId: string): string | null {
  return getRow(userId)?.stripe_customer_id ?? null
}

/**
 * Applies a subscription event to the user it belongs to.
 * Stripe does not promise event order, so a late "created" or "updated" event
 * must not bring back a subscription that was already cancelled.
 */
export function applySubscription(sub: Stripe.Subscription): void {
  const userId = sub.metadata?.userId
  if (!userId) return

  const existing = getRow(userId)
  if (existing?.stripe_subscription_id === sub.id && existing.subscription_status === 'canceled') return

  const plan: Plan = PAID_STATUSES.has(sub.status) ? 'pro' : 'free'
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id

  getDb()
    .prepare(`
      INSERT INTO user_plans (user_id, plan, stripe_customer_id, stripe_subscription_id, subscription_status, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT (user_id) DO UPDATE SET
        plan = excluded.plan,
        stripe_customer_id = excluded.stripe_customer_id,
        stripe_subscription_id = excluded.stripe_subscription_id,
        subscription_status = excluded.subscription_status,
        updated_at = excluded.updated_at
    `)
    .run(userId, plan, customerId, sub.id, sub.status)
}
