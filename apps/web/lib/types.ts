export type CallState = 'idle' | 'listening' | 'thinking' | 'speaking'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

export interface CallStore {
  callState: CallState
  messages: Message[]
  streamingText: string
  isMuted: boolean
  setCallState: (s: CallState) => void
  addMessage: (m: Message) => void
  setStreamingText: (t: string) => void
  setMuted: (v: boolean) => void
  reset: () => void
}
