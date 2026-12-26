import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { KEPT_TABLES, USER_TABLES, deleteUserData } from '@/lib/account'

const clerk = vi.hoisted(() => ({ deleted: [] as string[], fail: false }))
vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: async () => ({
    users: {
      deleteUser: async (id: string) => {
        if (clerk.fail) throw new Error('clerk down')
        clerk.deleted.push(id)
      },
    },
  }),
}))
vi.mock('@/lib/auth', () => ({ resolveUserId: async () => 'student' }))

import { DELETE } from '@/app/api/account/route'

const now = '2026-12-16T09:00:00Z'

function seed(userId: string) {
  const db = getDb()
  db.prepare('INSERT INTO user_profiles VALUES (?, ?, ?)').run(userId, 'thesis on bats', now)
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?)').run(`s-${userId}`, userId, 'chapter 2', 4, now, 'study')
  db.prepare(
    'INSERT INTO user_settings (user_id, provider, encrypted_key, model, updated_at) VALUES (?, ?, ?, ?, ?)',
  ).run(userId, 'anthropic', 'enc', 'm', now)
  db.prepare('INSERT INTO documents VALUES (?, ?, ?, ?, ?)').run(`d-${userId}`, userId, 'draft.pdf', 1, now)
  db.prepare('INSERT INTO doc_chunks VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    `c-${userId}`, `d-${userId}`, userId, 0, 'text', '[0.1,0.2]', now,
  )
  db.prepare('INSERT INTO goals (id, user_id, title, created_at) VALUES (?, ?, ?, ?)').run(`g-${userId}`, userId, 'ch3', now)
  db.prepare('INSERT INTO research_plans VALUES (?, ?, ?, ?, ?)').run(`p-${userId}`, userId, '3m', 'plan', now)
  db.prepare('INSERT INTO room_presence VALUES (?, ?, ?, ?)').run('room1', userId, 'Sam', now)
  db.prepare('INSERT INTO hosted_usage VALUES (?, ?, ?)').run(userId, '2026-12-16', 3)
  db.prepare('INSERT INTO speech_usage VALUES (?, ?, ?, ?)').run(userId, '2026-12-16', 'tts', 800)
}

function rowsFor(userId: string): number {
  const db = getDb()
  return USER_TABLES.reduce((sum, t) => {
    const row = db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(userId) as { n: number }
    return sum + Number(row.n)
  }, 0)
}

const send = (body: unknown) =>
  DELETE(
    new Request('http://test/api/account', {
      method: 'DELETE',
      body: JSON.stringify(body),
    }) as NextRequest,
  )

beforeEach(() => {
  const db = getDb()
  for (const t of USER_TABLES) db.exec(`DELETE FROM ${t}`)
  clerk.deleted = []
  clerk.fail = false
})
afterEach(() => vi.unstubAllEnvs())

describe('deleteUserData', () => {
  it('covers every table that stores a user_id', () => {
    const db = getDb()
    const tables = (
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]
    ).map((t) => t.name)
    const withUser = tables.filter((t) =>
      (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).some((c) => c.name === 'user_id'),
    )
    const handled = new Set<string>([...USER_TABLES, ...KEPT_TABLES])
    expect(withUser.filter((t) => !handled.has(t))).toEqual([])
  })

  it("removes one user's rows, embeddings included, and leaves others alone", () => {
    seed('student')
    seed('other')
    const counts = deleteUserData('student')
    expect(Object.values(counts).every((n) => n === 1)).toBe(true)
    expect(rowsFor('student')).toBe(0)
    expect(rowsFor('other')).toBe(USER_TABLES.length)
  })
})

describe('DELETE /api/account', () => {
  it('refuses without the typed confirmation and keeps the data', async () => {
    seed('student')
    for (const body of [{}, { confirm: 'delete' }, null]) {
      const res = await send(body)
      expect(res.status).toBe(400)
    }
    expect(rowsFor('student')).toBe(USER_TABLES.length)
  })

  it('wipes data and skips the sign-in account when auth is off', async () => {
    vi.stubEnv('CLERK_SECRET_KEY', '')
    seed('student')
    const res = await send({ confirm: 'DELETE' })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ dataDeleted: true, accountDeleted: false })
    expect(rowsFor('student')).toBe(0)
    expect(clerk.deleted).toEqual([])
  })

  it('also deletes the sign-in account when auth is on', async () => {
    vi.stubEnv('CLERK_SECRET_KEY', 'test')
    seed('student')
    const res = await send({ confirm: 'DELETE' })
    expect(await res.json()).toMatchObject({ dataDeleted: true, accountDeleted: true })
    expect(clerk.deleted).toEqual(['student'])
  })

  it('reports a failed sign-in deletion after the data is gone', async () => {
    vi.stubEnv('CLERK_SECRET_KEY', 'test')
    clerk.fail = true
    seed('student')
    const res = await send({ confirm: 'DELETE' })
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ error: 'account_delete_failed', dataDeleted: true })
    expect(rowsFor('student')).toBe(0)
  })
})
