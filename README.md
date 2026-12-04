# StudyBuddy AI

An AI study partner for PhD and university students that joins you on a video-call-style screen, talks with you, and remembers your project across months.

It came from a PhD problem: long projects, little supervision, and easy isolation. StudyBuddy combines three things:

1. **Presence.** An animated avatar in a Teams/Zoom-like layout, for body-doubling rather than a chatbot in a sidebar.
2. **Substance.** Claude drives the conversation. Users can bring their own key, which is stored encrypted.
3. **Memory.** Each session is summarised and stored, so the avatar learns your project, goals and recurring blockers.

## Features

- Voice in and out (Whisper speech-to-text, configurable text-to-speech), a focus timer, and an end-of-session journal
- A project library: upload PDFs and BibTeX and ask about them mid-call (retrieval-augmented), with answers that say when they come from your library and when from general knowledge
- Goals and milestones, plus 3- or 6-month plans generated from your profile and past sessions
- Wellbeing check-ins based on session patterns such as late nights, very long sessions and long gaps
- **Mock viva mode** (`/call?mode=viva`): an examiner that questions you on your own work
- Co-working rooms with presence and a shared focus timer

## Stack

pnpm + Turborepo monorepo · Next.js (`apps/web`) · Clerk auth · Anthropic Claude · OpenAI Whisper/TTS · SQLite memory store · shared packages for the avatar, LLM routing, memory and speech.

## Run it

```bash
pnpm install
cp .env.example apps/web/.env.local   # add your Clerk, Anthropic and OpenAI keys
pnpm dev
```

`CLAUDE.md` is the full design document: architecture, roadmap and what is deferred.
