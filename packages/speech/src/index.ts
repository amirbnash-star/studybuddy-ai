// Speech package — stub for Phase 0.
// Phase 1 will expose clean adapters for:
//   STT: OpenAI Whisper (cloud) | whisper.cpp (self-hosted) with silero-vad
//   TTS: ElevenLabs | OpenAI TTS | Kokoro/Piper (self-hosted)
// See CLAUDE.md §5 for the speech stack recommendations.

export type STTProvider = 'whisper-cloud' | 'whisper-local'
export type TTSProvider = 'elevenlabs' | 'openai' | 'kokoro'

// Phase 0: STT and TTS are called directly from Next.js API routes
