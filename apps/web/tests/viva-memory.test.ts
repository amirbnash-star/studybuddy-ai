import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { getLastViva, saveSession } from '@/lib/memory'

// Only the provider SDK and sign-in are faked; storage and prompts are real
const sdk = vi.hoisted(() => ({
  reply: '',
  failProfile: false,
  requests: [] as { system?: string; messages: { content: string }[] }[],
}))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      create: async (params: (typeof sdk.requests)[number]) => {
        sdk.requests.push(params)
        // The profile update is the only request without a system prompt
        if (sdk.failProfile && !params.system) throw new Error('provider down')
        return { content: [{ type: 'text', text: sdk.reply }] }
      },
      stream: async function* (params: (typeof sdk.requests)[number]) {
        sdk.requests.push(params)
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } }
      },
    }
  },
}))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'student' }) }))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { POST as summarize } from '@/app/api/memory/summarize/route'
import { POST as chat } from '@/app/api/chat/route'

const request = (body: unknown) =>
  new Request('http://test', { method: 'POST', body: JSON.stringify(body) }) as NextRequest

const transcript = ['ready', 'Why 12 interviews?', 'It felt like enough', 'Enough by what measure?'].map(
  (content, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content }),
)
const endCall = (mode?: string) => summarize(request({ messages: transcript, mode }))

async function systemPromptFor(mode: string) {
  sdk.requests = []
  const res = await chat(request({ mode, messages: [{ role: 'user', content: 'ready' }] }))
  await res.text()
  return sdk.requests[0].system ?? ''
}

beforeEach(() => {
  vi.stubEnv('OPENAI_API_KEY', '')
  getDb().exec('DELETE FROM sessions; DELETE FROM user_profiles; DELETE FROM hosted_usage')
  sdk.reply = '**Weak answers**\n- Why 12 interviews? No saturation argument.'
  sdk.requests = []
  sdk.failProfile = false
})

it('reports the notes as saved when only the profile update fails', async () => {
  sdk.failProfile = true
  const res = await endCall('viva')
  expect(await res.json()).toEqual({ ok: true })
  expect(getLastViva('student')).toContain('No saturation argument.')
})

it('brings weak answers from one mock viva into the next', async () => {
  expect((await endCall('viva')).status).toBe(200)
  // Enough study sessions to push the viva out of the general recent-sessions memory
  for (let i = 0; i < 6; i++) saveSession('student', `study ${i}`, 4)

  const system = await systemPromptFor('viva')
  expect(system).toContain('## The last mock viva')
  expect(system).toContain('Why 12 interviews? No saturation argument.')
})

it('gives a first mock viva no history to refer to', async () => {
  saveSession('student', 'study notes', 4)
  expect(await systemPromptFor('viva')).not.toContain('## The last mock viva')
})

it('keeps the examiner history out of ordinary study sessions', async () => {
  await endCall('viva')
  expect(await systemPromptFor('study')).not.toContain('## The last mock viva')
})

it('hands the previous viva to the note-taker so unfixed weak answers are carried over', async () => {
  await endCall('viva')
  sdk.requests = []
  await endCall('viva')
  expect(sdk.requests[0].system).toContain('**Weak answers**')
  expect(sdk.requests[0].messages[0].content).toContain('No saturation argument.')
})

it('keeps the earlier weak answers when the note-taker returns nothing', async () => {
  await endCall('viva')
  sdk.reply = '  '
  await endCall('viva')
  expect(getLastViva('student')).toContain('No saturation argument.')
})

it('treats a call without a mode as a study session', async () => {
  await endCall()
  expect(sdk.requests[0].system).toContain('**Worked on**')
  expect(getLastViva('student')).toBeNull()
})

it("never returns another student's viva", () => {
  saveSession('other', 'their weak answers', 4, 'viva')
  expect(getLastViva('student')).toBeNull()
})

it('upgrades a database created before sessions had a mode', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sb-'))
  const file = path.join(dir, 'old.db')
  try {
    const old = new DatabaseSync(file)
    old.exec(`
      CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, summary TEXT NOT NULL,
        message_count INTEGER NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO sessions VALUES ('1', 'student', 'old notes', 4, '2026-12-01T00:00:00Z');
    `)
    old.close()
    vi.stubEnv('DATABASE_PATH', file)
    vi.resetModules()
    const memory = await import('@/lib/memory')
    expect(memory.getRecentSessions('student')).toEqual(['old notes'])
    expect(memory.getLastViva('student')).toBeNull()
    ;(await import('@/lib/db')).getDb().close()
  } finally {
    vi.unstubAllEnvs()
    vi.resetModules()
    rmSync(dir, { recursive: true, force: true })
  }
})
