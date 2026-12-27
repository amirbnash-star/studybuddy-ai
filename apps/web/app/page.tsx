import Link from 'next/link'
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs'

const hasClerk = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY

const VIVA_PATH = '/call?mode=viva'
// Clerk reads redirect_url after sign-up, so a new student lands in the mock
// viva they clicked on instead of back on this page.
const VIVA_SIGN_UP_PATH = `/sign-up?redirect_url=${encodeURIComponent(VIVA_PATH)}`

const PRIMARY =
  'inline-flex items-center justify-center bg-accent hover:bg-accent-hover transition-colors ' +
  'text-white font-semibold rounded-xl px-8 py-4 text-lg'
const SECONDARY =
  'inline-flex items-center justify-center bg-surface-raised hover:bg-surface-overlay transition-colors ' +
  'text-gray-300 font-semibold rounded-xl px-6 py-4 text-lg border border-white/5'

const NAV = [
  ['/viva', 'Viva notes'],
  ['/goals', 'Goals'],
  ['/plan', 'Plan'],
  ['/library', 'Library'],
  ['/room', 'Co-working room'],
  ['/settings', 'Settings'],
] as const

// Every line here describes something the app does today. Keep it that way.
const STEPS = [
  {
    title: 'Upload your thesis',
    body: 'Add a PDF of your draft, or the papers it builds on. The examiner uses them to ask about your own work.',
  },
  {
    title: 'Answer out loud',
    body: 'You get one question at a time on a video-call screen, with follow-ups when an answer is weak.',
  },
  {
    title: 'See what to work on',
    body: 'End the call to get a list of your weak answers and what was missing. Your next mock viva comes back to them.',
  },
]

function NavLinks() {
  return NAV.map(([href, label]) => (
    <Link key={href} href={href} className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
      {label}
    </Link>
  ))
}

function StartButtons() {
  return (
    <>
      <Link href={VIVA_PATH} className={PRIMARY}>
        Start a mock viva
      </Link>
      <Link href="/library" className={SECONDARY}>
        Upload your thesis
      </Link>
    </>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 sm:px-8 py-5">
        <span className="font-bold text-gray-200 tracking-tight">StudyBuddy AI</span>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* Clerk components throw without a provider, so skip them in local mode */}
          {hasClerk ? (
            <>
              <SignedOut>
                <Link href="/sign-in" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
                  Sign in
                </Link>
              </SignedOut>
              <SignedIn>
                <NavLinks />
                <UserButton afterSignOutUrl="/" />
              </SignedIn>
            </>
          ) : (
            <NavLinks />
          )}
        </nav>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="max-w-2xl text-center">
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-5">
            Face a mock viva before the real one
          </h1>
          <p className="text-lg text-gray-400 mb-10 leading-relaxed">
            An AI examiner questions you on your own thesis and challenges weak answers, so you can
            find the gaps before your defense does.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
            {hasClerk ? (
              <>
                <SignedIn>
                  <StartButtons />
                </SignedIn>
                <SignedOut>
                  <Link href={VIVA_SIGN_UP_PATH} className={PRIMARY}>
                    Try a mock viva free
                  </Link>
                </SignedOut>
              </>
            ) : (
              <StartButtons />
            )}
          </div>
        </div>

        <section aria-labelledby="how-it-works" className="w-full max-w-4xl mt-16">
          <h2 id="how-it-works" className="sr-only">
            How it works
          </h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map(({ title, body }, i) => (
              <li key={title} className="bg-surface-raised rounded-2xl p-6 border border-white/5">
                <h3 className="font-semibold text-gray-200 mb-2">
                  {i + 1}. {title}
                </h3>
                <p className="text-sm text-gray-400 leading-relaxed">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="between-vivas" className="max-w-2xl mt-12 text-center">
          <h2 id="between-vivas" className="font-semibold text-gray-200 mb-2">
            Viva still months away?
          </h2>
          <p className="text-gray-400 leading-relaxed">
            Use StudyBuddy as a study partner that remembers your project, tracks your goals and plans
            the months ahead.{' '}
            <Link href="/call" className="text-gray-200 underline underline-offset-4 hover:text-white">
              Start a study session
            </Link>
          </p>
        </section>
      </main>

      <footer className="px-6 py-8 text-center text-sm text-gray-400">
        The examiner is an AI, so check its feedback with your supervisor. You can delete your
        account and all stored data in Settings.
      </footer>
    </div>
  )
}
