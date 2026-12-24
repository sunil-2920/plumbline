import { useEffect } from 'react'
import { native } from './native'

/** Keeps a phone's screen on while the person is standing or lying away from it. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false
    void native?.awake({ on: true })
    navigator.wakeLock?.request('screen').then(l => { if (gone) void l.release(); else lock = l }).catch(() => {})
    return () => { gone = true; void lock?.release(); void native?.awake({ on: false }) }
  }, [])
}
