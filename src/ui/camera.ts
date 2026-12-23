import { useCallback, useEffect, useRef, useState } from 'react'
import type { PoseSource } from '../pose/types'
import { HEALTHY, STIFF } from '../sim/body'

const simParam = new URLSearchParams(location.search).get('sim')
/** ?sim=stiff or ?sim=healthy plays a made-up body, so the app can be tried without a camera. */
export const SIM = simParam === null ? null : simParam === 'healthy' ? HEALTHY : STIFF

function cameraError(e: unknown) {
  const n = e instanceof DOMException ? e.name : ''
  if (n === 'NotAllowedError') return 'Camera access is blocked. Allow the camera for this page in your browser settings, then try again.'
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera was found on this device.'
  if (n === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.'
  if (!window.isSecureContext) return 'Phones only allow the camera over https. Open the https address instead.'
  return `The camera or body tracker could not start. ${e instanceof Error ? e.message : ''}`
}

/** Camera, body tracker and screen lock for one live screen. All three are released when it closes. */
export function useCamera() {
  const video = useRef<HTMLVideoElement>(null), source = useRef<PoseSource | null>(null)
  const [user, setUser] = useState(true)
  const [ready, setReady] = useState(false)
  const [tries, setTries] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (SIM) { setReady(true); return }
    let gone = false, stream: MediaStream | undefined
    setReady(false); setError('')
    ;(async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('This browser gives no camera access here.')
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: user ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
        if (gone) { s.getTracks().forEach(t => t.stop()); return }
        stream = s
        video.current!.srcObject = s
        await video.current!.play()
        if (!source.current) {
          const { createMediaPipeSource } = await import('../pose/mediapipe')
          const made = await createMediaPipeSource()
          if (gone) { made.close(); return }
          source.current = made
        }
        if (!gone) setReady(true)
      } catch (e) { if (!gone) { stream?.getTracks().forEach(t => t.stop()); setError(cameraError(e)) } }
    })()
    return () => { gone = true; stream?.getTracks().forEach(t => t.stop()) }
  }, [user, tries])

  useEffect(() => {
    // Keep a phone's screen awake while the person is standing back from it.
    let lock: WakeLockSentinel | undefined, gone = false
    navigator.wakeLock?.request('screen').then(l => { if (gone) void l.release(); else lock = l }).catch(() => {})
    return () => { gone = true; void lock?.release(); source.current?.close(); source.current = null }
  }, [])

  const retry = useCallback(() => setTries(n => n + 1), [])
  const fail = useCallback((e: unknown) => { setReady(false); setError(cameraError(e)) }, [])
  return { video, source, user, setUser, ready, error, retry, fail }
}
