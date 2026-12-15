import { NextRequest } from 'next/server'
import { resolveUserId } from '@/lib/auth'
import { getStripe, getStripeCustomerId, isBillingEnabled } from '@/lib/billing'

// Starts a Stripe-hosted subscription checkout. The price itself lives in the
// Stripe dashboard (STRIPE_PRICE_ID), so changing it needs no code change.
export async function POST(req: NextRequest) {
  if (!isBillingEnabled()) {
    return Response.json({ error: 'billing_disabled' }, { status: 404 })
  }

  const userId = await resolveUserId()
  const origin = process.env.APP_URL ?? req.nextUrl.origin
  const customer = getStripeCustomerId(userId) ?? undefined

  const session = await getStripe().checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: process.env.STRIPE_PRICE_ID, quantity: 1 }],
    customer,
    client_reference_id: userId,
    // The webhook reads the user from the subscription, not the session,
    // because renewals and cancellations arrive without a checkout session.
    subscription_data: { metadata: { userId } },
    allow_promotion_codes: true,
    success_url: `${origin}/call?upgraded=1`,
    cancel_url: `${origin}/call`,
  })

  if (!session.url) return Response.json({ error: 'checkout_failed' }, { status: 502 })
  return Response.json({ url: session.url })
}
