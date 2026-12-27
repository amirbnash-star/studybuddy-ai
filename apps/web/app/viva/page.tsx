import type { Metadata } from 'next'
import Link from 'next/link'
import { resolveUserId } from '@/lib/auth'
import { getLastVivaSession } from '@/lib/memory'
import { parseVivaNotes } from '@/lib/viva-notes'

export const metadata: Metadata = { title: 'Your viva notes | StudyBuddy AI' }
export const dynamic = 'force-dynamic'

function Section({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <section className="bg-surface-raised rounded-2xl p-6 mb-4">
      <h2 className="font-semibold text-gray-200 mb-3">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-gray-400">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={i} className="px-4 py-3 rounded-xl bg-surface-overlay text-sm text-gray-200 leading-relaxed">
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default async function VivaNotesPage() {
  const last = getLastVivaSession(await resolveUserId())
  // The first line is a heading for the AI's benefit; the page shows its own date
  const text = last?.summary.replace(/^### Mock viva.*\n/, '') ?? ''
  const notes = parseVivaNotes(text)

  return (
    <main className="min-h-screen bg-surface px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-gray-100">Your viva notes</h1>
          <Link href="/" className="text-sm text-gray-400 hover:text-gray-200 transition-colors">
            ← Back
          </Link>
        </div>

        <p className="text-sm text-gray-400 mb-6 leading-relaxed">
          {last
            ? `From your mock viva on ${new Date(last.created_at).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })}. Weak answers stay on the list until you give a convincing one.`
            : 'After your first mock viva, the answers to work on appear here.'}
        </p>

        {last &&
          (notes ? (
            <>
              <Section title="Work on these" items={notes.weak} empty="No weak answers on the list." />
              <Section title="Now solid" items={notes.solid} empty="Nothing has moved here yet." />
              {notes.covered.length > 0 && <Section title="Covered" items={notes.covered} empty="" />}
            </>
          ) : (
            <div className="bg-surface-raised rounded-2xl p-6 mb-4 whitespace-pre-wrap text-sm text-gray-200 leading-relaxed">
              {text}
            </div>
          ))}

        <Link
          href="/call?mode=viva"
          className="inline-flex mt-4 bg-accent hover:bg-accent-hover transition-colors text-white font-semibold rounded-xl px-6 py-3"
        >
          {!last ? 'Start a mock viva' : notes?.weak.length ? 'Practice these again' : 'Start another mock viva'}
        </Link>

        <p className="mt-6 text-sm text-gray-400">
          These notes are written by an AI, so check them with your supervisor.
        </p>
      </div>
    </main>
  )
}
