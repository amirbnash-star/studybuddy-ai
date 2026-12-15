import type Stripe from 'stripe'
import { applySubscription, getStripe, isBillingEnabled } from '@/lib/billing'

// Stripe calls this directly, so it must stay outside Clerk protection
// (see middleware.ts). Trust comes from the signature, not a session.
export async function POST(req: Request) {
  if (!isBillingEnabled()) return new Response('billing disabled', { status: 404 })

  const signature = req.headers.get('stripe-signature')
  if (!signature) return new Response('missing signature', { status: 400 })

  let event: Stripe.Event
  try {
    // The raw body is required: re-serialised JSON would fail the signature check.
    event = getStripe().webhooks.constructEvent(
      await req.text(),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!, // checked by isBillingEnabled
    )
  } catch {
    return new Response('invalid signature', { status: 400 })
  }

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      applySubscription(event.data.object)
      break
  }

  return Response.json({ received: true })
}
