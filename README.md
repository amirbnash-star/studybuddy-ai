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

Run the tests with `pnpm --filter @studybuddy/web test`.

### Hosted message limit

Users without their own key talk to Claude on the deployment's key. `HOSTED_DAILY_MESSAGE_LIMIT` in `apps/web/.env.local` caps how many messages each of them can send per day (UTC):

| Value | Effect |
|---|---|
| not set | 30 a day when Clerk is configured, unlimited in local development without Clerk |
| a whole number | that many messages a day |
| `0` | users must bring their own key |

Users with their own key are never limited. The cap counts chat messages only. Speech, plans, session summaries and library uploads also use the deployment's keys, so set spending limits with your providers too.

### Paid plan (Stripe)

When a free user hits the daily limit, the call screen offers an upgrade button that opens Stripe Checkout. Paying users get `PRO_DAILY_MESSAGE_LIMIT` messages a day (100 if not set). Billing stays off until all three Stripe settings are present:

| Variable | Value |
|---|---|
| `STRIPE_SECRET_KEY` | secret key from the Stripe dashboard (use a `sk_test_` key until launch) |
| `STRIPE_PRICE_ID` | the recurring price to sell, e.g. `price_...`. Change the price in Stripe, not in code |
| `STRIPE_WEBHOOK_SECRET` | signing secret of a webhook endpoint pointing at `/api/billing/webhook` |
| `APP_URL` | optional public URL used for checkout return links; defaults to the request origin |
| `PRO_DAILY_MESSAGE_LIMIT` | optional daily cap for paying users |

The webhook endpoint needs the `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted` events. To test locally, run `stripe listen --forward-to localhost:3000/api/billing/webhook` and use the signing secret it prints. Subscribers cannot yet manage or cancel their plan from the app; do that in the Stripe dashboard for now.

`CLAUDE.md` is the full design document: architecture, roadmap and what is deferred.
