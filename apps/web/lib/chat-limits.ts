// Bounds on what one /api/chat request may send to the model.
//
// The hosted daily cap counts requests, not tokens. Without these bounds one
// "message" could carry a whole thesis, and the client resends the full call
// transcript every turn, so late turns in a long call cost many times more
// than early ones. Both make the cost of a free user unbounded.

/** Matches the typed-input cap in the call screen; about 4 minutes of speech. */
export const MAX_USER_CHARS = 4_000
/** Replies are capped at 1,024 output tokens (lib/llm.ts), roughly 4,000 characters. */
export const MAX_ASSISTANT_CHARS = 8_000
/** 20 exchanges. Older turns are dropped; past sessions reach the model as memory summaries. */
export const MAX_HISTORY_MESSAGES = 40
/** Anthropic rejects images over 5 MB; a 1280px JPEG frame at quality 0.7 is far below this. */
export const MAX_IMAGE_CHARS = 5_000_000

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

export type OversizeError = {
  error: 'message_too_long' | 'image_too_large'
  limit: number
}

/** Returns why the request is too large, or null if it is within bounds. */
export function findOversize(messages: ChatMessage[], image?: string): OversizeError | null {
  for (const m of messages) {
    const limit = m.role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS
    if (m.content.length > limit) return { error: 'message_too_long', limit }
  }
  if (image && image.length > MAX_IMAGE_CHARS) {
    return { error: 'image_too_large', limit: MAX_IMAGE_CHARS }
  }
  return null
}

/**
 * Keeps the most recent turns. The kept window starts on a user turn,
 * because the Anthropic API rejects a conversation that opens with the assistant.
 */
export function trimHistory(messages: ChatMessage[]): ChatMessage[] {
  if (messages.length <= MAX_HISTORY_MESSAGES) return messages
  const recent = messages.slice(-MAX_HISTORY_MESSAGES)
  const firstUser = recent.findIndex((m) => m.role === 'user')
  return firstUser === -1 ? recent : recent.slice(firstUser)
}
