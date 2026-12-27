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
- **Mock viva mode** (`/call?mode=viva`): an examiner that questions you on your own work, lists your weak answers and what was missing when you end the call (`/viva`), and asks about them again next time
- Co-working rooms with presence and a shared focus timer
- Delete your account and all stored data, including the search index of your papers, from Settings

## Stack

pnpm + Turborepo monorepo · Next.js (`apps/web`) · Clerk auth · Anthropic Claude · OpenAI Whisper/TTS · SQLite memory store · shared packages for the avatar, LLM routing, memory and speech.

## Run it

```bash
pnpm install
cp .env.example apps/web/.env.local   # add your Anthropic key; Clerk and OpenAI are optional locally
pnpm dev
```

To try it on your own machine, `ANTHROPIC_API_KEY` is the only key you need. Without Clerk keys, `pnpm dev` skips sign-in and everything is saved under one local user. Without an OpenAI key, voice uses the browser's own speech recognition (Chrome and Edge only).

A production server (`next start`) will not run without sign-in: it answers every request with a 503 that names the missing keys. Otherwise every visitor would share one account and the hosted message limit would be off. Set both `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.

Run the tests with `pnpm --filter @studybuddy/web test`.

### Hosted message limit

Users without their own key talk to Claude on the deployment's key. `HOSTED_DAILY_MESSAGE_LIMIT` in `apps/web/.env.local` caps how many messages each of them can send per day (UTC):

| Value | Effect |
|---|---|
| not set | 30 a day when Clerk is configured, unlimited in local development without Clerk |
| a whole number | that many messages a day |
| `0` | users must bring their own key |

Users with their own key are never limited. This cap counts chat messages; voice has its own allowance (below). To keep the cost of one message bounded, the server rejects a message over 4,000 characters (413, before the message is counted) and sends the model only the last 40 turns of a call; earlier sessions still reach it as memory summaries. These limits are in `apps/web/lib/chat-limits.ts`. Plans, session summaries and library uploads also use the deployment's keys and are not capped, so set spending limits with your providers too.

### Voice limit

With an `OPENAI_API_KEY`, speech runs on the deployment's key for everyone, including users who bring their own chat key. Two settings in `apps/web/.env.local` cap it per user per day (UTC):

| Setting | Default with Clerk | Counts |
|---|---|---|
| `HOSTED_DAILY_TTS_CHARACTERS` | 30000 | characters the avatar speaks |
| `HOSTED_DAILY_STT_SECONDS` | 900 | seconds of recorded speech |

`0` means browser voice only. Without Clerk, both are unlimited unless set. When an allowance runs out the call carries on with the browser's own voice and speech recognition (recognition needs Chrome or Edge). Recordings over 5 MB are rejected.

`CLAUDE.md` is the full design document: architecture, roadmap and what is deferred.
