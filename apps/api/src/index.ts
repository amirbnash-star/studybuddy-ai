// API server — stub for Phase 0.
// Phase 0 uses Next.js API routes instead of this server for speed.
// Phase 1 will migrate the real-time orchestration layer here:
//   - WebSocket server for low-latency audio streaming
//   - Turn-taking state machine (listening → thinking → speaking)
//   - STT/TTS pipeline with interruptibility
//   - Memory controller integration
// See CLAUDE.md §3 for the architecture.

import express from 'express'

const app = express()
const PORT = process.env.PORT ?? 3001

app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', phase: 0 })
})

app.listen(PORT, () => {
  console.log(`[api] listening on port ${PORT}`)
})
