import { useEffect, useState, type ReactNode } from 'react'
import type { Muscle } from '../figure/shape'
import type { Scene } from '../figure/scene'
import { sceneFor } from '../figure/scene'
import { INFO, type CoachId } from '../workout/moves'
import { Figure, likeOf } from './Figure'
import { toneOf } from './tone'

const all = (...m: Muscle[]): Scene['muscles'] => m.map(x => [x, 'both'])
export const UPPER = all('neck', 'delts', 'chest', 'back', 'sides'), LOWER = all('quads', 'hams', 'glutes', 'calves', 'hipFront'), WHOLE = [...UPPER, ...LOWER]
const NAME: Record<Muscle, string> = { quads: 'thighs', hams: 'hamstrings', glutes: 'buttocks', calves: 'calves', chest: 'chest', delts: 'shoulders', triceps: 'back of arms', biceps: 'front of arms', abs: 'stomach', back: 'upper back', sides: 'sides', neck: 'neck', hipFront: 'front of hips' }
/** Every muscle these exercises work or stretch, both sides, with their names. */
export function worked(ids: CoachId[]) {
  const seen = [...new Set(ids.flatMap(id => sceneFor(likeOf(id), id).muscles.map(m => m[0])))]
  return { muscles: all(...seen), names: seen.map(m => NAME[m]) }
}

/** A lit studio backdrop with someone in it. On phones it reaches the screen's edges and melts into the page. */
export const Scene3D = ({ className = 'tone', children }: { className?: string; children: ReactNode }) => <section className={`scene ${className}`}>{children}</section>

/** Someone standing still while level lines are laid over the joints, which is what the check does. */
export function Measured({ upper, lower }: { upper: boolean; lower: boolean }) {
  const lines: [string, number, boolean][] = [['Shoulders', 26, upper], ['Hips', 51, upper || lower], ['Knees', 71, lower], ['Ankles', 89, lower]]
  return <div className="measured"><Figure id="postureFront" label="A 3D person facing you, with level lines across the shoulders, hips, knees and ankles" />
    <ul aria-hidden="true">{lines.map(([n, y, on]) => <li key={n} className={on ? 'on' : ''} style={{ top: `${y}%` }}><span>{n}</span></li>)}</ul></div>
}

/** Front and back views with the same muscles lit. */
export const BodyMap = ({ muscles, label }: { muscles: Scene['muscles']; label: string }) => <div className="bodymap" key={muscles.length}><div><Figure still id="postureFront" muscles={muscles} label={label} /><small>Front</small></div><div><Figure still turn={Math.PI} id="postureFront" muscles={muscles} label="" /><small>Back</small></div></div>

export const Tick = () => <span className="tickmark"><svg viewBox="0 0 24 24" aria-label="Done" role="img"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>

/** An exercise as a poster. The whole poster opens it. */
export const Poster = ({ id, note, done }: { id: CoachId; note?: string; done?: boolean }) => <a className={`poster ${toneOf(id)} ${done ? 'ok' : ''}`} href={`#/exercise/${id}`}><Figure still id={likeOf(id)} exercise={id} label="" />
  <span className="name"><b>{INFO[id].name}</b>{note && <small>{note}</small>}</span>{done && <Tick />}</a>

/** The person turning while one area after another lights up, as the check goes through them. */
export function Scan({ over, label }: { over: Scene['muscles']; label: string }) {
  const [n, setN] = useState(0)
  useEffect(() => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t = setInterval(() => setN(x => x + 1), 1300); return () => clearInterval(t) }, [])
  const step = Math.max(1, Math.ceil(over.length / 3))
  return <Figure spin id="postureFront" muscles={over.filter((_, i) => i % step === n % step)} label={label} />
}

const LOOP = 3.4 // seconds in one repetition of the demonstration
/** The coach at work: good repetitions count, the third does not. */
export function RepDemo() {
  const [now, setNow] = useState({ n: 0, bad: false, end: false })
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => {
      const s = performance.now() / 1000, rep = Math.floor(s / LOOP) % 9, end = s % LOOP > 1.5, bad = rep === 2, n = (rep > 2 ? rep - 1 : Math.min(rep, 2)) + (end && !bad ? 1 : 0)
      setNow(o => (o.n === n && o.bad === bad && o.end === end ? o : { n, bad, end }))
    }, 100)
    return () => clearInterval(t)
  }, [])
  const no = now.bad && now.end
  return <div className={`repdemo ${no ? 'no' : ''}`}><p className="tally" aria-hidden="true">{now.n}</p>
    <Figure id="squatSide" exercise="squat" wrong={now.bad} label="A 3D person squatting while the app counts the good repetitions" />
    <p className="call" aria-hidden="true">{no ? 'Chest up. Not counted' : now.n ? 'Good rep' : 'Ready'}</p></div>
}
