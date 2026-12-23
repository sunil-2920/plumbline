import { useEffect, useState, type RefObject } from 'react'
import type { PoseSource, TrackerMode } from '../pose/types'

/** How fast this device tracks, and a second way of running the tracker for devices where the first goes wrong. */
export function Tracker({ source, ready, mode, onSwitch }: { source: RefObject<PoseSource | null>; ready: boolean; mode: TrackerMode; onSwitch: () => void }) {
  const [rate, setRate] = useState(0)
  useEffect(() => {
    if (!ready) { setRate(0); return }
    let was = source.current?.count ?? 0, at = performance.now()
    const id = setInterval(() => {
      const n = source.current?.count ?? 0, now = performance.now()
      setRate(Math.round((n - was) * 1000 / (now - at))); was = n; at = now
    }, 2000)
    return () => clearInterval(id)
  }, [ready, mode, source])
  const real = source.current?.mode ?? mode
  return <p className="quiet tracker">Tracking mode {real === 'GPU' ? 'A' : 'B'}{rate > 0 && <>, {rate} pictures a second{rate < 8 && ' (slow on this device)'}</>}. <button className="link" onClick={onSwitch} disabled={!ready}>Lines off your body? Try mode {mode === 'GPU' ? 'B' : 'A'}</button></p>
}
