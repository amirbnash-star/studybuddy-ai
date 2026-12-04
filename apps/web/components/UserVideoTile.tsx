'use client'

import { useEffect, useRef, useState } from 'react'

export default function UserVideoTile() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [hasCamera, setHasCamera] = useState(false)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        streamRef.current = stream
        setHasCamera(true)
      })
      .catch(() => setDenied(true))

    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  // Apply the stream to the video element after it mounts (hasCamera → true → <video> renders)
  useEffect(() => {
    if (hasCamera && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [hasCamera])

  return (
    <div className="relative w-36 h-24 rounded-xl overflow-hidden bg-surface-overlay border border-white/5 flex items-center justify-center">
      {hasCamera ? (
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover scale-x-[-1]"
        />
      ) : (
        <div className="flex flex-col items-center gap-1">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="1.5">
            <path d="M15.75 10.5 20.45 6.75A.75.75 0 0 1 21.75 7.5v9a.75.75 0 0 1-1.3.5l-4.7-3.75v-2.75Z" />
            <rect x="1.5" y="6" width="14.25" height="12" rx="2.25" />
            {denied && <line x1="3" y1="3" x2="21" y2="21" />}
          </svg>
          <span className="text-[10px] text-gray-600">{denied ? 'No camera' : 'Starting…'}</span>
        </div>
      )}
      <div className="absolute bottom-1.5 left-2">
        <span className="text-[10px] text-gray-400">You</span>
      </div>
    </div>
  )
}
