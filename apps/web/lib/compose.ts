import type { CallState } from './types'

// Long enough to paste a paragraph of a draft for critique, short enough that
// one typed message cannot blow up the hosted model's input cost.
export const MAX_TYPED_MESSAGE_CHARS = 4000

// Typing is allowed while the avatar is idle or speaking (sending interrupts it),
// but not mid-recording or while a reply is being generated.
export function canSendTyped(state: CallState): boolean {
  return state === 'idle' || state === 'speaking'
}

// Returns the text to send, or null when there is nothing to send.
export function prepareTypedMessage(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  return text.slice(0, MAX_TYPED_MESSAGE_CHARS)
}
