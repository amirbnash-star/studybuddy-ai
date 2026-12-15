import { describe, expect, it } from 'vitest'
import { MAX_TYPED_MESSAGE_CHARS, canSendTyped, prepareTypedMessage } from '@/lib/compose'

describe('prepareTypedMessage', () => {
  it('trims surrounding whitespace', () => {
    expect(prepareTypedMessage('  my chapter 3 is stuck \n')).toBe('my chapter 3 is stuck')
  })

  it.each(['', '   ', '\n\t'])('returns null for blank input %j', (v) => {
    expect(prepareTypedMessage(v)).toBeNull()
  })

  it('caps very long pastes', () => {
    const out = prepareTypedMessage('a'.repeat(MAX_TYPED_MESSAGE_CHARS + 50))
    expect(out).toHaveLength(MAX_TYPED_MESSAGE_CHARS)
  })
})

describe('canSendTyped', () => {
  it('allows sending when idle or interrupting the avatar', () => {
    expect(canSendTyped('idle')).toBe(true)
    expect(canSendTyped('speaking')).toBe(true)
  })

  it('blocks sending while recording or waiting for a reply', () => {
    expect(canSendTyped('listening')).toBe(false)
    expect(canSendTyped('thinking')).toBe(false)
  })
})
