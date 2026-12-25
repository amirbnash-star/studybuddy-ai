import type { Metadata } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import './globals.css'

export const metadata: Metadata = {
  title: 'StudyBuddy AI: mock viva practice for PhD students',
  description:
    'Practice your thesis defense with an AI examiner that questions you on your own work and challenges weak answers.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // ClerkProvider throws without a publishable key — skip it when auth isn't configured
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <html lang="en">
        <body>{children}</body>
      </html>
    )
  }

  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorBackground: '#0f1117',
          colorInputBackground: '#1a1d27',
          colorInputText: '#e5e7eb',
          colorText: '#e5e7eb',
          colorTextSecondary: '#9ca3af',
          colorPrimary: '#6366f1',
          borderRadius: '0.75rem',
        },
      }}
    >
      <html lang="en">
        <body>{children}</body>
      </html>
    </ClerkProvider>
  )
}
