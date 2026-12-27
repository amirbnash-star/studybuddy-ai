import { NextResponse } from 'next/server'
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { getAuthMode } from './lib/auth-mode'

// Routes that require a signed-in user
const isProtectedRoute = createRouteMatcher([
  '/call(.*)',
  '/viva(.*)',
  '/settings(.*)',
  '/library(.*)',
  '/goals(.*)',
  '/plan(.*)',
  '/room(.*)',
  '/api/chat',
  '/api/tts',
  '/api/transcribe',
  '/api/settings',
  '/api/account',
  '/api/rag(.*)',
  '/api/goals',
  '/api/plan',
  '/api/room',
])

const withClerk = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect()
})

// Read env explicitly so Next inlines each value into the edge bundle.
const mode = getAuthMode({
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
})

// clerkMiddleware throws "Missing publishableKey" on every request when Clerk
// isn't configured, so it must not run at all in local mode.
export default mode.kind === 'clerk'
  ? withClerk
  : function noAuthMiddleware() {
      if (mode.kind === 'local') return NextResponse.next()
      return new NextResponse(mode.message, {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jinja2|txt|xml|ico|webp|apng|png|jpg|jpeg|gif|svg|ttf|woff|woff2|eot|otf)).*)',
    '/(api|trpc)(.*)',
  ],
}
