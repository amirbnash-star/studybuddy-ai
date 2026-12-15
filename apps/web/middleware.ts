import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

// Routes that require a signed-in user
const isProtectedRoute = createRouteMatcher([
  '/call(.*)',
  '/settings(.*)',
  '/library(.*)',
  '/goals(.*)',
  '/plan(.*)',
  '/room(.*)',
  '/api/chat',
  '/api/tts',
  '/api/transcribe',
  '/api/settings',
  '/api/rag(.*)',
  '/api/goals',
  '/api/plan',
  '/api/room',
  // Not /api/billing/webhook: Stripe calls it without a session
  '/api/billing/checkout',
])

export default clerkMiddleware(async (auth, req) => {
  // Skip route protection when Clerk keys are not configured (local dev without auth)
  if (!process.env.CLERK_SECRET_KEY) return
  if (isProtectedRoute(req)) await auth.protect()
})

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jinja2|txt|xml|ico|webp|apng|png|jpg|jpeg|gif|svg|ttf|woff|woff2|eot|otf)).*)',
    '/(api|trpc)(.*)',
  ],
}
