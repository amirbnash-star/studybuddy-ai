// Decides whether requests go through Clerk. Kept free of Clerk imports so it
// runs in the edge middleware and in unit tests.
//
// - clerk: both keys set.
// - local: no keys and not production. Lets someone try the app with only an
//   Anthropic key; everyone shares one local user (lib/auth.ts).
// - misconfigured: anything else. Production without auth would hand every
//   visitor the same account and an unlimited hosted-message budget
//   (lib/usage.ts), so we refuse to serve instead.
export type AuthMode = { kind: 'clerk' } | { kind: 'local' } | { kind: 'misconfigured'; message: string }

type Env = Partial<Record<'NODE_ENV' | 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY' | 'CLERK_SECRET_KEY', string>>

export function getAuthMode(env: Env): AuthMode {
  const hasPublishable = !!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  const hasSecret = !!env.CLERK_SECRET_KEY

  if (hasPublishable && hasSecret) return { kind: 'clerk' }

  if (hasPublishable !== hasSecret) {
    const missing = hasPublishable ? 'CLERK_SECRET_KEY' : 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'
    return {
      kind: 'misconfigured',
      message: `Sign-in is half set up: ${missing} is missing. Set both Clerk keys, or remove both to run locally without sign-in.`,
    }
  }

  if (env.NODE_ENV === 'production') {
    return {
      kind: 'misconfigured',
      message:
        'Sign-in is not configured. Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY before running in production, or use `pnpm dev` to try StudyBuddy locally without sign-in.',
    }
  }

  return { kind: 'local' }
}
