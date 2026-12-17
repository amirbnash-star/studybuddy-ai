import { describe, expect, it } from 'vitest'
import { getAuthMode } from '@/lib/auth-mode'

const pk = 'pk_test_x'
const sk = 'sk_test_x'

describe('getAuthMode', () => {
  it('uses Clerk when both keys are set, in any environment', () => {
    for (const NODE_ENV of ['development', 'production']) {
      expect(getAuthMode({ NODE_ENV, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, CLERK_SECRET_KEY: sk })).toEqual({
        kind: 'clerk',
      })
    }
  })

  it('runs without sign-in in development when no keys are set', () => {
    expect(getAuthMode({ NODE_ENV: 'development' })).toEqual({ kind: 'local' })
    expect(getAuthMode({ NODE_ENV: 'test', CLERK_SECRET_KEY: '', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: '' })).toEqual({
      kind: 'local',
    })
  })

  // A production server without auth would give every visitor the same
  // account and unlimited hosted messages, so it must refuse to serve.
  it('refuses to serve in production without keys', () => {
    const mode = getAuthMode({ NODE_ENV: 'production' })
    expect(mode.kind).toBe('misconfigured')
    if (mode.kind === 'misconfigured') expect(mode.message).toMatch(/CLERK_SECRET_KEY/)
  })

  it.each([
    [{ CLERK_SECRET_KEY: sk }, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'],
    [{ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk }, 'CLERK_SECRET_KEY'],
  ])('names the missing key when only one is set (%o)', (keys, missing) => {
    const mode = getAuthMode({ NODE_ENV: 'development', ...keys })
    expect(mode.kind).toBe('misconfigured')
    if (mode.kind === 'misconfigured') expect(mode.message).toContain(missing)
  })
})
