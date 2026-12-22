import { expect, it } from 'vitest'
import {
  MAX_ASSISTANT_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_IMAGE_CHARS,
  MAX_USER_CHARS,
  findOversize,
  trimHistory,
  type ChatMessage,
} from '@/lib/chat-limits'

const turns = (n: number): ChatMessage[] =>
  Array.from({ length: n }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `turn ${i}`,
  }))

it('accepts messages at the limit and rejects one character over', () => {
  expect(findOversize([{ role: 'user', content: 'x'.repeat(MAX_USER_CHARS) }])).toBeNull()
  expect(findOversize([{ role: 'user', content: 'x'.repeat(MAX_USER_CHARS + 1) }])).toEqual({
    error: 'message_too_long',
    limit: MAX_USER_CHARS,
  })
})

it('allows longer assistant turns than user turns, but not unbounded ones', () => {
  const reply = (n: number): ChatMessage[] => [
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'x'.repeat(n) },
  ]
  expect(findOversize(reply(MAX_USER_CHARS + 1))).toBeNull()
  expect(findOversize(reply(MAX_ASSISTANT_CHARS + 1))?.error).toBe('message_too_long')
})

it('rejects oversized screen-share images', () => {
  const ok = [{ role: 'user' as const, content: 'look' }]
  expect(findOversize(ok, 'data:image/jpeg;base64,abc')).toBeNull()
  expect(findOversize(ok, 'x'.repeat(MAX_IMAGE_CHARS + 1))?.error).toBe('image_too_large')
})

it('leaves short conversations unchanged', () => {
  const short = turns(MAX_HISTORY_MESSAGES)
  expect(trimHistory(short)).toBe(short)
})

it('keeps only recent turns, starting on a user turn', () => {
  const long = turns(MAX_HISTORY_MESSAGES + 5) // window would start on an assistant turn
  const kept = trimHistory(long)
  expect(kept.length).toBeLessThanOrEqual(MAX_HISTORY_MESSAGES)
  expect(kept[0].role).toBe('user')
  expect(kept.at(-1)).toEqual(long.at(-1))
})
