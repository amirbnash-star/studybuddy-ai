import { existsSync } from 'fs'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

const clerk = vi.hoisted(() => ({ signedIn: false }))
vi.mock('@clerk/nextjs', () => ({
  SignedIn: ({ children }: { children: ReactNode }) => (clerk.signedIn ? children : null),
  SignedOut: ({ children }: { children: ReactNode }) => (clerk.signedIn ? null : children),
  UserButton: () => null,
}))

async function links(options: { clerk: boolean; signedIn?: boolean }) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', options.clerk ? 'pk_test_placeholder' : '')
  clerk.signedIn = options.signedIn ?? false
  const { default: LandingPage } = await import('@/app/page')
  const html = renderToStaticMarkup(createElement(LandingPage))
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
}

afterEach(() => vi.unstubAllEnvs())

it('sends a new visitor to sign up and then straight into the mock viva', async () => {
  const hrefs = await links({ clerk: true })
  const signUp = hrefs.find((h) => h.startsWith('/sign-up'))
  expect(new URL(signUp ?? '', 'http://test').searchParams.get('redirect_url')).toBe('/call?mode=viva')
  expect(hrefs).toContain('/sign-in')
  expect(hrefs).not.toContain('/settings')
})

it.each([
  ['signed in', { clerk: true, signedIn: true }],
  ['local mode without Clerk', { clerk: false }],
])('links to the viva and to pages that exist: %s', async (_name, options) => {
  const hrefs = await links(options)
  expect(hrefs).toContain('/call?mode=viva')
  expect(hrefs).not.toContain('/sign-in')
  for (const href of hrefs) {
    const path = new URL(href, 'http://test').pathname
    expect(existsSync(`app${path}/page.tsx`), href).toBe(true)
  }
})
