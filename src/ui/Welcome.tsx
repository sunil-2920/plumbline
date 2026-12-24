import { useRef, useState } from 'react'
import { Figure } from './Figure'
import { RepDemo, Scan, WHOLE } from './Stage'

const SEEN = 'plumbline.welcomed'
export const welcomed = () => { try { return !!localStorage.getItem(SEEN) } catch { return true } }
const remember = () => { try { localStorage.setItem(SEEN, '1') } catch { /* shown again next time */ } }

/** The first thing a new person sees on a phone: the coach at work, before any question or form. */
export function Welcome({ minutes, onTry, onCheck, onLook }: { minutes: number; onTry: () => void; onCheck: () => void; onLook: () => void }) {
  const track = useRef<HTMLDivElement>(null), [at, setAt] = useState(0)
  const to = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const leave = (then: () => void) => () => { remember(); then() }
  return <main className={`welcomes at${at}`}>
    {at < 2 && <button className="skip" onClick={() => to(2)}>Skip</button>}
    <div className="track" ref={track} onScroll={e => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
      <section className="slide tone t-knee"><RepDemo /><div className="say"><h1>A coach that sees every rep</h1><p>Good ones count. For the others, it tells you out loud what to fix.</p></div></section>
      <section className="slide tone t-trunk"><Scan over={WHOLE} label="A 3D person turning while different muscles light up" /><div className="say"><h1>Find what’s tight or uneven</h1><p>Move in front of your camera. See how each area does, and get exercises for it.</p></div></section>
      <section className="slide tone t-shoulder"><Figure who="woman" id="press" exercise="press" label="A 3D person pressing dumbbells overhead" /><div className="say"><h1>Want to see it work?</h1>
        <div className="acts"><button className="go" onClick={leave(onTry)}>Try 8 squats now</button><button onClick={leave(onCheck)}>Quick body check, about {minutes} min</button><button className="link" onClick={leave(onLook)}>Look around first</button></div>
        <p className="small">No account. Video stays on your device.</p></div></section>
    </div>
    <div className="dots">{[0, 1, 2].map(i => <button key={i} aria-label={`Page ${i + 1} of 3`} aria-current={i === at ? 'step' : undefined} onClick={() => to(i)} />)}{at < 2 && <button className="next" onClick={() => to(at + 1)}>Next</button>}</div>
  </main>
}
