import { useEffect, useState, type ReactNode } from 'react'
import type { Area } from '../analysis/exercises'
import type { Muscle } from '../figure/shape'
import type { Scene } from '../figure/scene'
import { sceneFor } from '../figure/scene'
import { INFO, type CoachId } from '../workout/moves'
import { Figure, likeOf } from './Figure'

/** Each body area has its own coloured stage, so a colour always means the same place. */
export type Hue = 'ink' | 'sky' | 'butter' | 'sage' | 'lilac' | 'clay'
const HUE: Record<Area, Hue> = { neck: 'lilac', shoulder: 'butter', trunk: 'sage', hip: 'sky', knee: 'clay', ankle: 'lilac' }
export const hueOf = (id: CoachId): Hue => HUE[INFO[id].areas[0]]

const all = (...m: Muscle[]): Scene['muscles'] => m.map(x => [x, 'both'])
export const UPPER = all('neck', 'delts', 'chest', 'back', 'sides'), LOWER = all('quads', 'hams', 'glutes', 'calves', 'hipFront'), WHOLE = [...UPPER, ...LOWER]
const NAME: Record<Muscle, string> = { quads: 'thighs', hams: 'hamstrings', glutes: 'buttocks', calves: 'calves', chest: 'chest', delts: 'shoulders', triceps: 'back of arms', biceps: 'front of arms', abs: 'stomach', back: 'upper back', sides: 'sides', neck: 'neck', hipFront: 'front of hips' }
/** Every muscle these exercises work or stretch, both sides, with their names. */
export function worked(ids: CoachId[]) {
  const seen = [...new Set(ids.flatMap(id => sceneFor(likeOf(id), id).muscles.map(m => m[0])))]
  return { muscles: all(...seen), names: seen.map(m => NAME[m]) }
}

/** A coloured, lit space for the 3D person. */
export const Stage = ({ hue, className = '', children }: { hue: Hue; className?: string; children: ReactNode }) => <section className={`stagebox ${hue} ${className}`}>{children}</section>

/** An exercise as a poster. The whole poster opens it. */
export const Poster = ({ id, note }: { id: CoachId; note?: string }) => <a className={`poster ${hueOf(id)}`} href={`#/exercise/${id}`}><Figure still id={likeOf(id)} exercise={id} label="" /><span><b>{INFO[id].name}</b>{note && <small>{note}</small>}</span></a>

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
