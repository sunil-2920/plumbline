import { useEffect, useState } from 'react'
import { feedback, WRONG, type ReportedSet, type Wrong } from '../coach/feedback'
import { native } from './native'

declare const __BUILT__: string
const canShare = !!native || 'share' in navigator
type Hints = { getHighEntropyValues?: (k: string[]) => Promise<{ model?: string; platform?: string; platformVersion?: string }> }

/** Browsers on Android give the phone model only when asked. iPhones never do. */
async function deviceName() {
  const h = await (navigator as Navigator & { userAgentData?: Hints }).userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).catch(() => undefined)
  return [h?.model, h?.platform && `${h.platform} ${h.platformVersion ?? ''}`.trim(), navigator.userAgent].filter(Boolean).join('; ')
}

/** Lets someone say the app judged them wrongly. Nothing leaves the device until they send the text themselves. */
export function WrongReport({ name, sets, onOpen }: { name: string; sets: ReportedSet[]; /** So a rest timer can wait. */ onOpen?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false), [what, setWhat] = useState<Wrong | null>(null), [note, setNote] = useState('')
  const [device, setDevice] = useState(navigator.userAgent), [state, setState] = useState<'' | 'sent' | 'copied' | 'failed'>('')
  useEffect(() => { let on = true; void deviceName().then(d => { if (on) setDevice(d) }); return () => { on = false } }, [])
  const show = (o: boolean) => { setOpen(o); onOpen?.(o); if (!o) { setWhat(null); setNote(''); setState('') } }
  if (!open) return <p className="quiet">Did the app judge you wrongly? <button className="link" onClick={() => show(true)}>That was wrong</button></p>
  const text = what ? feedback({ name, what, note, sets, device, version: __BUILT__ }) : ''
  const copy = () => navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
  const share = () => (native ? native.share({ text }) : navigator.share({ text })).then(() => setState('sent'), e => { if (e?.name !== 'AbortError') void copy() })
  const edit = (f: () => void) => { f(); setState('') }
  return <section className="wrong" aria-label="Report a mistake"><h2>What was wrong?</h2>
    <div className="row">{WRONG.map(w => <button key={w} aria-pressed={what === w} onClick={() => edit(() => setWhat(w))}>{w}</button>)}</div>
    {what && <><label htmlFor="wrong-note">What did you do, and on which phone or laptop? (optional)</label>
      <textarea id="wrong-note" rows={2} maxLength={500} value={note} onChange={e => edit(() => setNote(e.target.value))} />
      <p className="quiet">Send the report to the person who gave you this app. It has no video or pictures, and nothing is sent until you choose where.</p>
      <details open={state === 'failed' || undefined}><summary>Read the report</summary><pre>{text}</pre></details>
      <p role="status">{state === 'copied' ? 'Copied. Paste it into a message.' : state === 'sent' ? 'Thank you. That helps make the app fairer.' : state === 'failed' ? 'Copying was blocked. Select the text above and copy it.' : ''}</p></>}
    <div className="row">{what && (canShare && <button className="primary" onClick={share}>Share report</button>)}{what && <button className={canShare ? '' : 'primary'} onClick={copy}>Copy report</button>}<button onClick={() => show(false)}>{state ? 'Close' : 'Cancel'}</button></div></section>
}
