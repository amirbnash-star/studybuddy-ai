// Minimal Web Speech API types for cross-browser support.
// Defined here because @types/node@22 can shadow TypeScript's DOM lib globals.

export interface SpeechRecognitionCtor {
  new (): SpeechRecognitionInstance
}

export interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onstart: (() => void) | null
  onend: (() => void) | null
  onresult: ((e: SpeechRecognitionResultEvent) => void) | null
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null
}

export interface SpeechRecognitionResultEvent {
  resultIndex: number
  results: {
    length: number
    [i: number]: { isFinal: boolean; [j: number]: { transcript: string } }
  }
}

export interface SpeechRecognitionErrorEvent {
  error: string
}
