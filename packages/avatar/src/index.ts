// Avatar package — stub for Phase 0.
// Phase 1 will implement:
//   - Ready Player Me avatar loading via Three.js + React Three Fiber
//   - Lipsync driver (wawa-lipsync or Oculus visemes from TTS audio)
//   - Idle animations and expressions
// See CLAUDE.md §5 for options and recommendations.

export type AvatarState = 'idle' | 'listening' | 'thinking' | 'speaking'
export type AvatarExpression = 'neutral' | 'thinking' | 'encouraging' | 'concerned'

// Phase 0: avatar is a simple SVG in the web app — no Three.js yet
