import Link from 'next/link'
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs'

const hasClerk = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY

export default function LandingPage() {
  // Auth not configured — show simple landing that links straight to the call
  if (!hasClerk) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-accent/10 border border-accent/20 px-4 py-1.5 text-sm text-accent">
            Phase 1
          </div>
          <h1 className="text-5xl font-bold tracking-tight mb-4">
            StudyBuddy<span className="text-accent"> AI</span>
          </h1>
          <p className="text-lg text-gray-400 mb-10 leading-relaxed">
            A voice-first AI research supervisor that knows your project, remembers your sessions,
            and keeps you moving toward your next milestone.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/call"
              className="inline-flex items-center gap-3 bg-accent hover:bg-accent-hover
                         transition-colors text-white font-semibold rounded-xl px-8 py-4 text-lg"
            >
              Start Session
            </Link>
            <Link
              href="/call?mode=viva"
              className="inline-flex items-center gap-2 bg-surface-raised hover:bg-surface-overlay
                         transition-colors text-gray-300 font-semibold rounded-xl px-6 py-4 text-lg border border-white/5"
            >
              Practice viva
            </Link>
          </div>
          <div className="mt-6 flex items-center justify-center gap-x-5 gap-y-2 flex-wrap text-sm text-gray-500">
            {[
              ['/goals', 'Goals'],
              ['/plan', 'Plan'],
              ['/library', 'Library'],
              ['/room', 'Co-working room'],
              ['/settings', 'Settings'],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-gray-300 transition-colors">
                {label}
              </Link>
            ))}
          </div>
        </div>
      </main>
    )
  }

  // Full auth-aware landing
  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <header className="flex items-center justify-between px-8 py-5">
        <span className="font-bold text-gray-200 tracking-tight">StudyBuddy AI</span>
        <div className="flex items-center gap-4">
          <SignedOut>
            <Link href="/sign-in" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="text-sm bg-accent hover:bg-accent-hover transition-colors text-white font-semibold rounded-lg px-4 py-2"
            >
              Get started
            </Link>
          </SignedOut>
          <SignedIn>
            {[
              ['/goals', 'Goals'],
              ['/plan', 'Plan'],
              ['/library', 'Library'],
              ['/room', 'Room'],
              ['/settings', 'Settings'],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                {label}
              </Link>
            ))}
            <UserButton afterSignOutUrl="/" />
          </SignedIn>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-accent/10 border border-accent/20 px-4 py-1.5 text-sm text-accent">
            Phase 1
          </div>
          <h1 className="text-5xl font-bold tracking-tight mb-4">
            StudyBuddy<span className="text-accent"> AI</span>
          </h1>
          <p className="text-lg text-gray-400 mb-10 leading-relaxed">
            A voice-first AI research supervisor that knows your project, remembers your sessions,
            and keeps you moving toward your next milestone.
          </p>
          <SignedIn>
            <div className="flex items-center justify-center gap-4">
              <Link
                href="/call"
                className="inline-flex items-center gap-3 bg-accent hover:bg-accent-hover
                           transition-colors text-white font-semibold rounded-xl px-8 py-4 text-lg"
              >
                Start Session
              </Link>
              <Link
                href="/call?mode=viva"
                className="inline-flex items-center gap-2 bg-surface-raised hover:bg-surface-overlay
                           transition-colors text-gray-300 font-semibold rounded-xl px-6 py-4 text-lg border border-white/5"
              >
                Practice viva
              </Link>
            </div>
          </SignedIn>
          <SignedOut>
            <div className="flex items-center justify-center gap-4">
              <Link href="/sign-up" className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover transition-colors text-white font-semibold rounded-xl px-8 py-4 text-lg">
                Get started free
              </Link>
              <Link href="/sign-in" className="inline-flex items-center gap-2 bg-surface-raised hover:bg-surface-overlay transition-colors text-gray-300 font-semibold rounded-xl px-8 py-4 text-lg border border-white/5">
                Sign in
              </Link>
            </div>
          </SignedOut>
        </div>
      </main>
    </div>
  )
}
