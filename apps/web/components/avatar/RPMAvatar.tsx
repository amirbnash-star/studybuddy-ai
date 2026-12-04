'use client'

import { useEffect, useRef, type MutableRefObject } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// Set NEXT_PUBLIC_AVATAR_URL in .env.local with your own Ready Player Me avatar.
// Generate one at https://readyplayer.me — export with ?morphTargets=ARKit
// AvatarTile will not render this component unless that env var is set.
const AVATAR_URL = process.env.NEXT_PUBLIC_AVATAR_URL ?? ''

interface Props {
  isSpeaking: boolean
  analyserRef: MutableRefObject<AnalyserNode | null>
}

interface BlinkState {
  nextBlink: number
  isBlinking: boolean
  blinkStart: number
}

function randomBlinkDelay() {
  return 3000 + Math.random() * 4000 // 3–7 s
}

export function RPMAvatar({ isSpeaking, analyserRef }: Props) {
  const { scene } = useGLTF(AVATAR_URL)

  // Head mesh that carries ARKit morph targets (jawOpen, eyeBlink*)
  const headMeshRef = useRef<THREE.Mesh | null>(null)
  // Reusable typed array so we never allocate inside useFrame
  const dataArrayRef = useRef<Uint8Array<ArrayBuffer> | null>(null)
  const blinkRef = useRef<BlinkState>({
    nextBlink: performance.now() + randomBlinkDelay(),
    isBlinking: false,
    blinkStart: 0,
  })

  useEffect(() => {
    headMeshRef.current = null
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh &&
        obj.morphTargetDictionary != null &&
        'jawOpen' in obj.morphTargetDictionary
      ) {
        headMeshRef.current = obj
      }
    })
  }, [scene])

  useFrame(() => {
    const mesh = headMeshRef.current
    if (!mesh?.morphTargetInfluences || !mesh.morphTargetDictionary) return

    const influences = mesh.morphTargetInfluences
    const dict = mesh.morphTargetDictionary

    // ── Jaw lipsync ────────────────────────────────────────────────────────────
    const jawIdx = dict['jawOpen']
    if (jawIdx !== undefined) {
      let target = 0
      if (isSpeaking && analyserRef.current) {
        if (!dataArrayRef.current) {
          dataArrayRef.current = new Uint8Array(analyserRef.current.frequencyBinCount)
        }
        analyserRef.current.getByteTimeDomainData(dataArrayRef.current)
        let sum = 0
        for (const v of dataArrayRef.current) {
          const n = (v - 128) / 128
          sum += n * n
        }
        // Amplify RMS so even quiet speech opens the jaw noticeably
        target = Math.min(1, Math.sqrt(sum / dataArrayRef.current.length) * 4)
      }
      influences[jawIdx] = THREE.MathUtils.lerp(influences[jawIdx] ?? 0, target, 0.35)
    }

    // ── Eye blink ──────────────────────────────────────────────────────────────
    const blinkLIdx = dict['eyeBlinkLeft']
    const blinkRIdx = dict['eyeBlinkRight']
    if (blinkLIdx !== undefined && blinkRIdx !== undefined) {
      const now = performance.now()
      const b = blinkRef.current

      if (!b.isBlinking && now >= b.nextBlink) {
        b.isBlinking = true
        b.blinkStart = now
      }

      if (b.isBlinking) {
        const t = (now - b.blinkStart) / 130 // 130 ms blink cycle
        let v: number
        if (t < 0.5) {
          v = t * 2 // close: 0 → 1
        } else if (t < 1) {
          v = (1 - t) * 2 // open: 1 → 0
        } else {
          v = 0
          b.isBlinking = false
          b.nextBlink = now + randomBlinkDelay()
        }
        influences[blinkLIdx] = v
        influences[blinkRIdx] = v
      }
    }
  })

  // Shift avatar down so camera frames head + shoulders at the default position
  return <primitive object={scene} position={[0, -1.0, 0]} />
}

// Preload only when a URL is configured — AvatarTile gates rendering anyway
if (AVATAR_URL) {
  useGLTF.preload(AVATAR_URL)
}
