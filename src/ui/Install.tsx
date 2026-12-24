import { useEffect, useState } from 'react'
import { NATIVE } from './native'

interface Ask extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let ask: Ask | null = null
const HIDE = 'plumbline.install'
const told = new Set<() => void>()
if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e as Ask; told.forEach(f => f()) })

/** On a phone's browser: how to open this full screen from the home screen, without the address bar. */
export function Install() {
  const [, redraw] = useState(0), [gone, setGone] = useState(() => { try { return !!localStorage.getItem(HIDE) } catch { return true } })
  useEffect(() => { const f = () => redraw(n => n + 1); told.add(f); return () => { told.delete(f) } }, [])
  const iphone = /iPhone|iPod/.test(navigator.userAgent), full = matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone
  if (NATIVE || gone || full || !(iphone || ask && matchMedia('(pointer: coarse)').matches)) return null
  const hide = () => { setGone(true); try { localStorage.setItem(HIDE, '1') } catch { /* asked again next time */ } }
  return <section className="tile install"><img src={`${import.meta.env.BASE_URL}icon-192.png`} alt="" width="52" height="52" /><div><h2>Use it as an app</h2>
    <p>{iphone ? 'In Safari, tap Share, then Add to Home Screen. It opens full screen, with its own fresh plan and history.' : 'Add it to your home screen. It opens full screen, without the address bar.'}</p>
    <p className="row">{!iphone && <button className="primary" onClick={() => { const a = ask!; ask = null; void a.prompt(); void a.userChoice.then(r => { if (r.outcome === 'accepted') hide(); else redraw(n => n + 1) }) }}>Add to home screen</button>}<button onClick={hide}>{iphone ? 'Got it' : 'Not now'}</button></p></div></section>
}
