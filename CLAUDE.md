# CLAUDE.md — StudyBuddy AI

> **Project codename:** StudyBuddy AI (working title — finalize later)
> **One-line pitch:** A web-based AI avatar that joins a "video call" with you and acts as a long-term, accountability-driven, personalized study partner / supervisor for PhD and university students working on multi-month projects.

This file is the source of truth for Claude Code. Read it before generating, refactoring, or scaffolding anything. When in doubt, prefer the choices documented here over your defaults.

---

## 1. Vision

PhD students and graduate researchers spend months, sometimes years, on a single project. They burn out, lose focus, isolate themselves, and frequently lack a supervisor who is available, patient, and deeply familiar with their day-to-day work.

StudyBuddy AI solves this with three things working together:

1. **Presence** — An on-screen avatar in a Teams/Zoom-like UI that *feels* like a co-worker is in the room with you. This is body-doubling, not just a chatbot in a sidebar.
2. **Substance** — An LLM that performs at or above PhD-level on the user's specific domain, either via the user's own LLM credentials or via a hosted high-quality model.
3. **Memory & adaptation** — Over weeks and months, the avatar learns the student's project, vocabulary, learning style, recurring blockers, and goals, becoming a genuinely individualized supervisor whose advice gets sharper over time.

The end-state experience: by month 6, the avatar knows your thesis better than most members of your committee, remembers what you struggled with three weeks ago, and pushes you toward your next milestone.

---

## 2. Core Features (MVP → V1 → V2)

### MVP (must ship)
- **Video-call-style UI** — full-window layout that mimics a Teams/Zoom call. Avatar tile + user webcam tile + chat panel + screen-share zone.
- **Animated talking avatar** — lipsync to TTS audio, idle motion, basic expressions (thinking, encouraging, concerned).
- **Voice in / voice out** — push-to-talk and continuous listening modes. Whisper for STT, configurable TTS.
- **BYOK (Bring Your Own Key)** — user pastes an OpenAI / Anthropic / Google / OpenRouter key and chooses a model. Keys stored encrypted client-side or in user-scoped vault.
- **Hosted default model** — for users who don't bring a key, a high-quality default (e.g., Claude Sonnet 4.5 / GPT-class) is available on a metered/free-tier basis.
- **Persistent memory per user** — every session is summarized and stored. The avatar remembers across sessions.
- **Pomodoro / focus timer** integrated into the call UI.
- **Session journal** — at end of each session, the avatar summarizes what was worked on and what's next.

### V1
- **Project knowledge base** — user uploads PDFs, papers, drafts, datasets; RAG-indexed and queryable mid-conversation.
- **Learning-style adaptation** — the avatar infers whether the user prefers Socratic prompting, direct answers, structured plans, or rubber-ducking, and adapts.
- **Goal & milestone tracking** — explicit project goals with deadlines, weekly check-ins, gentle accountability nudges.
- **Screen awareness (opt-in)** — user can share a tab/window and the avatar can see what they're working on (e.g., LaTeX draft, code, a paper).
- **Multiple avatar personas** — strict supervisor, encouraging coach, peer-style co-worker. User picks or switches.
- **Citation-aware mode** — when discussing literature, the avatar grounds claims in the user's RAG library and flags when it's speaking from general knowledge.

### V2 — ALL SHIPPED (Phase 3, zero-setup scope)
- **Co-working rooms** ✅ — `/room`: presence + shared focus timer via HTTP polling. Multi-peer video deferred to realtime server (see §7 deviation).
- **Integrations** ✅ (honest scope) — BibTeX `.bib` import into the RAG library (`lib/rag.ts`), which IS the Zotero/Mendeley/Overleaf export path. **DEFERRED:** OAuth integrations for Notion/Obsidian/Google Calendar/GitHub — each needs a registered OAuth app + per-service credentials, the same class of external setup the user deferred (see `project_todo_deferred.md`). Scaffold: add provider adapters under a `lib/integrations/` dir when credentials are provisioned.
- **Burnout / wellbeing detection** ✅ — `lib/wellbeing.ts`: derives pace/overwork signals from the `sessions` table (frequency, late-night, long sessions, gaps), injects one non-preachy check-in. Tone analysis deferred (needs transcript retention).
- **Long-horizon planning** ✅ — `/plan` + `/api/plan`: Claude generates 3/6-month plans from profile+goals+sessions; compact plan context steers calls.
- **Mock viva / defense practice** ✅ — `/call?mode=viva`: examiner stance replaces persona; grounded in profile + RAG library.

---

## 3. Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│                        Browser (Web App)                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │  Avatar      │  │  WebRTC /    │  │  Chat + Controls     │  │
│  │  Renderer    │  │  Mic / Cam   │  │  (timer, notes, etc.)│  │
│  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘  │
└─────────┼──────────────────┼─────────────────────┼─────────────┘
          │ audio out        │ audio in            │ text + state
          ▼                  ▼                     ▼
┌────────────────────────────────────────────────────────────────┐
│                    Real-time Orchestration Layer               │
│   STT (Whisper) → Turn manager → LLM → TTS → Lipsync driver    │
│                         │                                      │
│                         ▼                                      │
│              ┌──────────────────────┐                          │
│              │  Memory Controller   │                          │
│              │  (RAG + summaries +  │                          │
│              │   user profile)      │                          │
│              └──────────┬───────────┘                          │
└─────────────────────────┼──────────────────────────────────────┘
                          ▼
┌────────────────────────────────────────────────────────────────┐
│        Backend Services (API, Auth, Storage, Vector DB)        │
│  Postgres │ Vector DB (pgvector / Qdrant) │ Object storage     │
│  LLM Router (BYOK + hosted) │ Auth │ Billing                   │
└────────────────────────────────────────────────────────────────┘
```

### Key components
- **Avatar renderer** — start with an off-the-shelf solution (see Section 5) before considering anything custom. Lipsync must be driven by TTS phoneme output or audio-feature extraction.
- **Real-time orchestrator** — manages the turn-taking state machine: listening, thinking, speaking, interruptible. This is the heart of the "feels like a video call" experience.
- **LLM Router** — abstracts away whether the request goes to user's BYOK provider, the hosted default, or a fine-tuned/specialized model. Single internal interface; provider adapters underneath.
- **Memory Controller** — see Section 6.

---

## 4. LLM Integration — Two Modes

### Mode A: BYOK (Bring Your Own Key)
- Supported providers at launch: **Anthropic**, **OpenAI**, **Google (Gemini)**, **OpenRouter** (covers most others), **Ollama** (for local models on user's machine).
- User pastes key in settings; key is encrypted at rest and never leaves the user's account scope.
- Per-provider adapter handles auth, model list, streaming format, tool-calling format.
- Cost is on the user — show running token estimate in the UI.

### Mode B: Hosted Default Model
- A high-quality default model (target: Claude Sonnet 4.5 / Opus class or equivalent) provided by us.
- Metered: free tier with daily message cap, paid tier with higher caps.
  - **Built:** daily cap in `apps/web/lib/usage.ts`; paid tier via Stripe Checkout subscriptions (`lib/billing.ts`, `/api/billing/checkout`, `/api/billing/webhook`). Plan state lives in the `user_plans` table and is driven only by signed `customer.subscription.*` webhooks. Customer portal (self-serve cancel) not built yet.
- This is the path of least resistance for users who don't have an API key — it must Just Work on first sign-in.

### Routing rules (implement in `LLMRouter`)
1. If user has selected a BYOK provider and the key is valid → route there.
2. Else → route to hosted default.
3. For specific tasks (summarization of session, embedding generation), always use a small/cheap model regardless of mode, and bill it to the platform.
4. Streaming is mandatory for the conversational path — non-streaming responses break the "live conversation" feel.

---

## 5. Avatar & Real-Time Stack — Recommendations

Don't build a 3D avatar from scratch. Pick an option and ship.

| Option | Pros | Cons |
|---|---|---|
| **Ready Player Me + Three.js + custom lipsync** | Free, fully customizable, runs in browser | You build the lipsync yourself |
| **HeyGen / D-ID Streaming Avatars API** | Photorealistic, lipsync solved, fast | Per-minute cost, less control |
| **Simli / Tavus / Soul Machines** | Real-time, conversational-grade | Pricing, vendor lock-in |
| **TalkingHead.js (open source)** | Free, browser-based, decent quality | Less polished than commercial |

**Recommended starting point:** Ready Player Me avatars rendered in Three.js, lipsync via `wawa-lipsync` or Oculus visemes driven by the TTS output. Swap to a commercial provider only if quality becomes a blocker.

### Speech stack
- **STT (Phase 0):** Browser `SpeechRecognition` / `webkitSpeechRecognition` — Chrome/Edge only, zero cost, no server needed.
- **STT (Phase 1+):** OpenAI Whisper (cloud) for accuracy, or `whisper.cpp` / `faster-whisper` for self-hosted. Use VAD (`silero-vad`) for turn detection.
- **TTS (Phase 0):** Browser `speechSynthesis` — Chrome/Edge only, zero cost, voice quality varies by OS.
- **TTS (Phase 1+):** ElevenLabs for quality, OpenAI TTS for cost, Kokoro / Piper for self-hosted. Streaming TTS is required.
- **Turn-taking:** implement interruptibility — if the user starts speaking while the avatar is talking, the avatar stops mid-sentence. This single behavior is what separates "chatbot with a face" from "feels like a person."

---

## 6. Personalization & Long-Term Memory

This is the hardest and most important part of the product. The promise is that the avatar gets dramatically better over weeks. That requires real architecture, not just stuffing chat history into context.

### Three layers of memory

**1. Session memory (short-term)**
- Full transcript of the current session.
- Lives in the LLM context window during the call.

**2. Episodic memory (medium-term)**
- After each session, generate a structured summary: what was worked on, key decisions, open questions, mood/energy, blockers.
- Stored in Postgres + embedded in the vector DB.
- Retrieved by similarity at the start of subsequent sessions and during relevant moments.

**3. User Profile (long-term)**
A continuously-updated structured document (JSON or markdown) per user. Updated by a background job after each session. Includes:

- **Project context** — thesis title, research question, methodology, current chapter, supervisor name, deadline.
- **Knowledge graph** — key concepts, papers, datasets, people, tools the user works with.
- **Learning style profile** — observed preferences (Socratic vs. direct, verbose vs. concise, theory-first vs. example-first).
- **Recurring blockers** — things the user gets stuck on repeatedly.
- **Goals & milestones** — current goals, status, history of completed and abandoned ones.
- **Vocabulary & jargon** — domain-specific terms the user uses, with the user's preferred meanings.
- **Style & tone preferences** — how the user wants to be addressed, how blunt the feedback should be, time-of-day patterns.

### Retrieval strategy
At every user turn, the orchestrator builds the LLM context from:
1. System prompt (persona + role).
2. The user profile document (compressed).
3. Top-k retrieved episodic memories relevant to the current turn (vector search).
4. Relevant chunks from the user's RAG library (papers, drafts).
5. The current session transcript.

### Optional: per-user fine-tuning (later)
Once a user has months of high-quality interactions, offer an opt-in lightweight fine-tune (LoRA on an open model) to capture truly persistent style. This is V2+ territory — RAG + structured profile gets you 90% of the way there.

---

## 7. Tech Stack

This is the recommended stack. Don't deviate without a reason — Claude Code, please use this unless explicitly told otherwise.

### Frontend
- **Framework:** Next.js 14+ (App Router) + React 18 + TypeScript
- **Styling:** Tailwind CSS + shadcn/ui
- **3D / Avatar:** Three.js + React Three Fiber + Drei
- **Real-time audio:** Web Audio API + WebRTC + a streaming WebSocket to the backend
- **State:** Zustand for client state, TanStack Query for server state

### Backend
- **Runtime:** Node.js (TypeScript) for the API and orchestrator. Python microservice for any ML-heavy work (e.g., self-hosted Whisper).
- **API:** tRPC or REST + WebSocket (use `ws` or Socket.IO) for the real-time channel.
  - **DEVIATION (Phase 3.5):** Co-working rooms use HTTP heartbeat polling against `room_presence` in `node:sqlite` (`/api/room`), not WebSocket. Delivers real presence + shared body-doubling zero-setup. Multi-peer video and live avatar check-ins in rooms are DEFERRED until the realtime server (`apps/api`) is built — at which point `/room` upgrades from polling to WS.
- **Database:** Postgres (Supabase or Neon for managed).
- **Vector DB:** pgvector (start simple) — migrate to Qdrant if scale demands it.
  - **DEVIATION (Phase 2.1):** RAG currently uses brute-force cosine over embeddings stored in the built-in `node:sqlite` DB (`lib/rag.ts`), not pgvector. Reason: every Phase 0/1 component is zero-setup; pgvector needs a provisioned Postgres which was deferred. Adequate for a single user's library (thousands of chunks). Migrate to pgvector when multi-tenant scale demands it — the `doc_chunks.embedding` column (JSON) maps directly to a `vector` column.
- **Object storage:** S3-compatible (R2 or S3).
- **Auth:** Clerk or Supabase Auth or Auth.js.
- **Background jobs:** Inngest or Trigger.dev for session summarization and profile updates.

### Infra
- **Hosting:** Vercel (frontend) + Fly.io / Render / Railway for stateful backend services.
- **Observability:** PostHog (product analytics) + Sentry (errors) + a structured logger (Pino).

---

## 8. Project Structure

```
/
├── apps/
│   ├── web/              # Next.js frontend
│   └── api/              # Node backend (orchestrator + REST/WS)
├── packages/
│   ├── llm-router/       # Provider adapters + routing logic
│   ├── memory/           # Memory controller, profile builder, RAG
│   ├── avatar/           # Avatar renderer + lipsync
│   ├── speech/           # STT + TTS adapters
│   ├── shared-types/     # Shared TS types (zod schemas)
│   └── ui/               # Shared React components (shadcn-based)
├── services/
│   └── ml/               # Python service for self-hosted models (optional)
├── docs/
└── CLAUDE.md             # ← this file
```

Use a monorepo (pnpm workspaces or Turborepo).

---

## 9. Privacy, Security, and Ethics — NON-NEGOTIABLE

PhD work is often unpublished, sensitive, or commercially valuable. Treat user data as if it were medical records.

- **Encryption at rest** for all user content (papers, transcripts, profile).
- **Encryption in transit** — TLS everywhere, no exceptions.
- **BYOK keys** are encrypted with a per-user envelope key; never logged, never sent to third parties beyond the chosen LLM provider.
- **Data residency** — let users choose region (EU vs. US) at signup. Important for many universities.
- **Right to delete** — one-click full account + data wipe, including vector embeddings.
- **No training on user data by default.** When using BYOK, respect the provider's no-training options (e.g., OpenAI's `Zero Data Retention`, Anthropic's API). When using the hosted default, contractually guarantee no training.
- **Academic integrity guardrails** — the avatar is a study partner, not a ghostwriter. Build in a clear mode boundary: it can discuss, critique, and brainstorm; it should resist generating finished thesis prose to be submitted as the user's own. This is a *product* decision, not just a refusal — surface it in the UI.
- **Transparency about uncertainty** — when the avatar doesn't know something, it must say so. Hallucinated citations in academic work are catastrophic.

---

## 10. Things You (the User) Might Have Missed

A short list of things worth designing for early, even if not built day one:

- **Offline / degraded mode** — students work on planes, in libraries with bad wifi. At minimum, the avatar should fail gracefully and queue the session summary for later.
- **Health & wellbeing nudges** — eye breaks (20-20-20), posture, hydration, end-of-day shutdown ritual. These are a differentiator vs. plain ChatGPT.
- **Mood and energy logging** — a one-tap check-in at session start. Feeds into the personalization layer.
- **Language support** — many PhD students are non-native English speakers. Multi-language STT/TTS and the ability to think in one language and write in another matters.
- **Accessibility** — captions for the avatar's speech (always on by default), keyboard-only navigation, screen-reader friendly.
- **Voice cloning of the user's actual supervisor** — tempting, but **don't**. Consent and impersonation issues are too messy.
- **Exportable artifacts** — let users export session summaries as Markdown/PDF, profile as JSON, project knowledge as a ZIP. No lock-in.
- **Citation hygiene** — when the avatar references a paper, it should link to the user's own RAG library entry rather than risk hallucinated DOIs.
- **Mock-defense / adversarial mode** — students will love this near submission time.
- **Pricing model** — figure this out early. Suggested: free tier (BYOK only, limited memory), Pro tier (hosted model, full memory, integrations). Universities may want site licenses.
- **A name and visual identity** — "StudyBuddy AI" is a placeholder. The avatar's design (gender-neutral options, ethnicity options, animated vs. realistic) is a serious product decision.

---

## 11. Development Roadmap (suggested)

**Phase 0 — Spike (1–2 weeks)** ✅ complete
- Core loop: browser `SpeechRecognition` (STT) → Claude streaming (LLM) → browser `speechSynthesis` (TTS) → SVG avatar with sine-oscillation mouth animation.
- No OpenAI dependency — only `ANTHROPIC_API_KEY` required.
- **Chrome / Edge only** — Firefox does not ship `SpeechRecognition` by default. This is acceptable for a dev spike; Phase 1 replaces browser STT/TTS with proper services.

**Phase 1 — MVP (6–10 weeks)**
- Real avatar (Ready Player Me + Three.js + lipsync).
- Teams-style call UI.
- BYOK + hosted default routing.
- Per-user persistent memory (profile + episodic).
- Auth, billing scaffold, basic settings.
- **Swap browser TTS → ElevenLabs or OpenAI TTS** for voice quality, streaming audio, and cross-browser support.
- **Swap browser STT → OpenAI Whisper + silero-vad** for accuracy and turn detection.

**Phase 2 — V1 (next 2–3 months)**
- RAG library upload.
- Learning-style adaptation.
- Goal/milestone tracking.
- Screen-share awareness.
- Multiple personas.

**Phase 3 — V2**
- Co-working rooms, integrations, burnout detection, mock-viva mode.

---

## 12. Coding Conventions for Claude Code

When generating or editing code in this project:

- **TypeScript everywhere** in JS land. `strict: true` in `tsconfig`. No `any` without a comment justifying it.
- **Zod for all external data** — every LLM response, every API boundary, every form. Parse, don't trust.
- **Streaming-first** — any user-facing LLM response must stream. Non-streaming is a bug.
- **No secrets in code.** All keys via env vars; document new vars in `.env.example`.
- **Errors are values** — prefer `Result<T, E>` patterns or explicit try/catch with typed errors over throwing in business logic.
- **Tests** — Vitest for unit tests, Playwright for the call-UI critical paths. Don't write 100% coverage; write tests for the orchestrator state machine, the LLM router, and the memory controller — those are where bugs hurt.
- **Prefer composition over abstraction.** Don't introduce a base class or a generic provider interface until there are at least two concrete implementations.
- **Keep prompts in version control** — all system prompts and prompt templates live in `packages/llm-router/prompts/` as `.md` or `.ts` files. Diff-able, reviewable.
- **Comment the *why*, not the *what*.** Especially for prompt engineering choices.
- **Accessibility is not optional.** Use semantic HTML and shadcn/ui's accessible primitives.

### When in doubt
1. Ship the simplest thing that works end-to-end.
2. Optimize later, with profiling, on real user sessions.
3. The UX of the conversation (turn-taking, latency, interruption) matters more than model quality. A slightly weaker model with great turn-taking beats GPT-class with awkward pauses.

---

## 13. Open Questions to Resolve Before Building

Track these as GitHub issues:

1. Final product name + brand.
2. Hosted default model: Claude Sonnet 4.5? Cost/quality tradeoff with GPT-class alternatives?
3. Avatar provider: open-source (Ready Player Me) vs. commercial (HeyGen/Simli) for launch quality?
4. Pricing & tiers.
5. EU data residency at launch or later?
6. University partnership / site license go-to-market path.
7. Academic integrity stance — exact wording in product copy and refusal behavior.

---

## 14. How to Use This File

Claude Code: when starting any task in this repo, re-read this file. If the user's request conflicts with what's documented here, surface the conflict before acting. If you make a significant architectural decision while coding, update the relevant section of this file in the same PR.

This is a living document. Keep it ruthlessly current.
