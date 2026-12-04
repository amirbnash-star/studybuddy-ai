'use client'

import { Component, Suspense, type MutableRefObject, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import type { CallState } from '@/lib/types'
import { RPMAvatar } from './avatar/RPMAvatar'
import SVGAvatar from './SVGAvatar'

interface Props {
  state: CallState
  isSpeaking: boolean
  analyserRef: MutableRefObject<AnalyserNode | null>
}

// Only attempt 3D when the user has explicitly set their own avatar URL.
// The default bundled URL is unreliable — skipping it prevents uncaught fetch errors.
const has3DAvatar = !!(
  process.env.NEXT_PUBLIC_AVATAR_URL &&
  process.env.NEXT_PUBLIC_AVATAR_URL !== 'undefined'
)

// ── Error boundary ────────────────────────────────────────────────────────────

interface EBState { hasError: boolean }

class AvatarErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, EBState> {
  state: EBState = { hasError: false }
  static getDerivedStateFromError(): EBState { return { hasError: true } }
  render() { return this.state.hasError ? this.props.fallback : this.props.children }
}

function AvatarLoading() {
  return (
    <div className="flex items-center justify-center w-full h-full">
      <svg viewBox="0 0 200 200" className="w-48 h-48 opacity-20 animate-pulse select-none" aria-hidden>
        <circle cx="100" cy="100" r="82" fill="#2a3040" />
        <circle cx="100" cy="100" r="78" fill="#323a4f" />
        <ellipse cx="74" cy="88" rx="10" ry="11" fill="white" />
        <ellipse cx="126" cy="88" rx="10" ry="11" fill="white" />
      </svg>
    </div>
  )
}

// ── Main tile ─────────────────────────────────────────────────────────────────

export default function AvatarTile({ state, isSpeaking, analyserRef }: Props) {
  const svgAvatar = <SVGAvatar state={state} isSpeaking={isSpeaking} analyserRef={analyserRef} />

  return (
    <div className="relative bg-surface-raised rounded-2xl overflow-hidden w-full h-full min-h-[320px]">
      {has3DAvatar ? (
        <AvatarErrorBoundary fallback={svgAvatar}>
          <Suspense fallback={<AvatarLoading />}>
            <Canvas
              camera={{ position: [0, 0.6, 0.7], fov: 38 }}
              gl={{ antialias: true, alpha: true }}
              style={{ width: '100%', height: '100%' }}
            >
              <ambientLight intensity={0.7} />
              <directionalLight position={[0.5, 2, 2]} intensity={1.2} />
              <directionalLight position={[-2, 1, 0]} intensity={0.4} />
              <directionalLight position={[0, 1, -3]} intensity={0.2} />
              <RPMAvatar isSpeaking={isSpeaking} analyserRef={analyserRef} />
            </Canvas>
          </Suspense>
        </AvatarErrorBoundary>
      ) : (
        svgAvatar
      )}
    </div>
  )
}
