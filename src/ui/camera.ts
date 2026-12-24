import { useCallback, useEffect, useRef, useState } from 'react'
import type { PoseSource, TrackerMode } from '../pose/types'
import { HEALTHY, STIFF } from '../sim/body'
import { NATIVE, native } from './native'

const simParam = new URLSearchParams(location.search).get('sim')
/** ?sim=stiff or ?sim=healthy plays a made-up body, so the app can be tried without a camera. */
export const SIM = simParam === null ? null : simParam === 'healthy' ? HEALTHY : STIFF

/** Phones and tablets. */
const TOUCH = matchMedia('(pointer: coarse)').matches
const MODE_KEY = 'plumbline-tracking-mode'
const savedMode = (): TrackerMode => { try { return localStorage.getItem(MODE_KEY) === 'CPU' ? 'CPU' : 'GPU' } catch { return 'GPU' } }

/**
 * On a slow device the video runs ahead of the tracker, and lines drawn over it trail behind the person.
 * Showing the very picture that was tracked keeps the two together.
 */
export function drawTracked(ctx: CanvasRenderingContext2D, s: PoseSource | null, w: number, h: number, mirror: boolean) {
  if (!s || s.ms < 45) return false
  ctx.save()
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1) }
  ctx.drawImage(s.picture, 0, 0, w, h)
  ctx.restore()
  return true
}

function cameraError(e: unknown) {
  const n = e instanceof DOMException ? e.name : ''
  if (n === 'NotAllowedError') return NATIVE ? 'Camera access is blocked. Allow the camera for Everform in your phone’s settings, then try again.' : 'Camera access is blocked. Allow the camera for this page in your browser settings, then try again.'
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
  const [mode, setMode] = useState(savedMode)
  const [tries, setTries] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (SIM) { setReady(true); return }
    let gone = false, stream: MediaStream | undefined
    setReady(false); setError('')
    ;(async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('This browser gives no camera access here.')
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: user ? 'user' : 'environment', // Phone sensors are 4:3. Asking for 16:9 cuts the sides off, and arms and floor exercises need them.
          ...(TOUCH ? { width: { ideal: 960 }, height: { ideal: 720 } } : { width: { ideal: 1280 }, height: { ideal: 720 } }), frameRate: { ideal: 30 } } })
        if (gone) { s.getTracks().forEach(t => t.stop()); return }
        stream = s
        video.current!.srcObject = s
        await video.current!.play()
        if (!source.current) {
          const { createMediaPipeSource } = await import('../pose/mediapipe')
          const made = await createMediaPipeSource(mode)
          if (gone) { made.close(); return }
          source.current = made
        }
        if (!gone) setReady(true)
      } catch (e) { if (!gone) { stream?.getTracks().forEach(t => t.stop()); setError(cameraError(e)) } }
    })()
    return () => { gone = true; stream?.getTracks().forEach(t => t.stop()) }
  }, [user, tries, mode])

  useEffect(() => {
    // Keep a phone's screen awake while the person is standing back from it.
    let lock: WakeLockSentinel | undefined, gone = false
    void native?.awake({ on: true })
    navigator.wakeLock?.request('screen').then(l => { if (gone) void l.release(); else lock = l }).catch(() => {})
    return () => { gone = true; void lock?.release(); void native?.awake({ on: false }); source.current?.close(); source.current = null }
  }, [])

  const retry = useCallback(() => setTries(n => n + 1), [])
  const fail = useCallback((e: unknown) => { setReady(false); setError(cameraError(e)) }, [])
  const switchMode = useCallback(() => {
    const next = mode === 'GPU' ? 'CPU' : 'GPU'
    try { localStorage.setItem(MODE_KEY, next) } catch { /* private browsing: lasts until the page closes */ }
    setReady(false); source.current?.close(); source.current = null; setMode(next)
  }, [mode])
  return { mode, switchMode, video, source, user, setUser, ready, error, retry, fail }
}
