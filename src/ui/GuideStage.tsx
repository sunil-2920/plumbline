import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { doseShape } from '../plan/dose'
import { useAwake } from './awake'
import { Figure, likeOf } from './Figure'
import { toneOf } from './tone'
import { PauseMenu } from './PauseMenu'
import type { Voice } from './voice'

interface Part { work: boolean; secs: number; side: string; say: string }
const readFor = (s: string) => Math.ceil(s.split(/\s+/).length / 2.3) + 4 // seconds to hear it, and to get into place

/** One set as a timeline: get ready, do it, change sides, do it again. */
export function partsOf(id: ExerciseId, n: number): Part[] {
  const x = EXERCISES[id], d = doseShape(id), secs = d.hold ?? d.reps! * d.pace, intro = n === 1 ? `${x.name}. ${x.steps.join(' ')}` : `${x.name}, set ${n}. Get into position.`
  const go = d.hold ? `Hold for ${d.hold} seconds` : 'Go'
  if (!d.sides) return [{ work: false, secs: readFor(intro), side: '', say: intro }, { work: true, secs, side: '', say: go }]
  return [{ work: false, secs: readFor(intro), side: 'First side', say: intro }, { work: true, secs, side: 'First side', say: go }, { work: false, secs: 8, side: 'Other side', say: 'Now the other side.' }, { work: true, secs, side: 'Other side', say: go }]
}

/** Leads one set the camera cannot judge: the 3D person shows it, the voice counts and times it. */
export function GuideStage({ id, n, of, turn, overlay, voice, hurt, onEnd, onExit }: { id: ExerciseId; n: number; of: number; turn: number; overlay?: ReactNode; voice: { current: Voice }; hurt: (back: () => void) => ReactNode; onEnd: () => void; onExit: () => void }) {
  const x = EXERCISES[id], d = doseShape(id), parts = useMemo(() => partsOf(id, n), [id, n]), review = !!overlay
  const [at, setAt] = useState({ part: 0, t: 0 }), [paused, setPaused] = useState<false | 'pause' | 'hurt'>(false), [sound, setSound] = useState(voice.current.on)
  const ended = useRef(onEnd), spoken = useRef(''), clock = useRef({ part: 0, t: 0 }); ended.current = onEnd
  useAwake()
  useEffect(() => { const v = voice.current; return () => v.stop() }, [voice])
  useEffect(() => { clock.current = { part: 0, t: 0 }; spoken.current = ''; setAt({ part: 0, t: 0 }) }, [turn])
  const jump = () => { const c = clock.current; if (c.part + 1 >= parts.length) { voice.current.say('Done. Relax.'); ended.current() } else { clock.current = { part: c.part + 1, t: 0 }; setAt(clock.current) } }
  const next = useRef(jump); next.current = jump
  useEffect(() => {
    if (paused || review) return
    let last = performance.now()
    const once = (key: string, text: string) => { const k = `${clock.current.part} ${key}`; if (spoken.current !== k) { spoken.current = k; voice.current.say(text) } }
    const tick = setInterval(() => {
      // Out of sight, it waits.
      if (document.hidden) { last = performance.now(); return }
      const now = performance.now(), c = clock.current, p = parts[c.part]
      // After a phone call or a locked screen, carry on from where it stopped.
      c.t += Math.min(1, (now - last) / 1000); last = now
      if (c.t < 0.2) once('start', p.say)
      else if (p.work && d.reps && c.t > 1) { const r = Math.floor(c.t / d.pace) + 1; if (r > 1 && r <= d.reps) once(`rep ${r}`, r === d.reps ? 'Last one' : `${r}`) }
      else if (p.work && d.hold && d.hold >= 20 && c.t > d.hold / 2 && c.t < d.hold / 2 + 1) once('half', 'Halfway')
      if (c.t >= p.secs) next.current(); else setAt({ ...c })
    }, 100)
    return () => clearInterval(tick)
  }, [paused, review, parts, d, voice, turn])

  const p = parts[Math.min(at.part, parts.length - 1)], left = Math.max(0, Math.ceil(p.secs - at.t)), rep = d.reps && Math.min(d.reps, Math.floor(at.t / d.pace) + 1)
  const again = () => { clock.current = { part: at.part, t: 0 }; spoken.current = ''; setAt(clock.current); setPaused(false) }
  return <div className={`live guide ${toneOf(id)} ${review ? 'reviewing' : ''}`}>
    <div className="stage">
      {!review && <><Figure id={likeOf(id)} exercise={id} label={`Demonstration: ${x.name}`} />
        <p className={`score ${p.work ? '' : 'soon'}`} role="timer"><b>{p.work && rep ? rep : left}</b><span>{!p.work ? 'Get ready' : rep ? `of ${d.reps}` : 'seconds left'}</span></p>
        {p.side && <p className="simtag">{p.side}</p>}
        <div className="bar"><i style={{ transform: `scaleX(${p.work ? Math.min(1, at.t / p.secs) : 0})` }} /></div></>}
      {overlay && <div className="overlay review" key={turn}>{overlay}</div>}
      {paused && <div className="overlay" role="alertdialog" aria-label={paused === 'hurt' ? 'Stopped' : 'Paused'}>{paused === 'hurt' ? hurt(() => setPaused(false))
        : <PauseMenu again="Carry on" onAgain={again} sound={sound} onSound={() => { const on = !sound; setSound(on); voice.current.on = on }} onExit={onExit} />}</div>}
    </div>
    <aside className="panel" hidden={review}>
      <div><h1>{x.name}<small>Set {n} of {of}. The camera is off, so go by how it feels.</small></h1>
        {p.work ? <p className="now">{x.feel}</p> : <ol className="now">{x.steps.map(s => <li key={s}>{s}</li>)}</ol>}</div>
      <button onClick={jump} disabled={!!paused}>{p.work ? 'Finished this' : 'I’m ready'}</button>
      <div className="controls"><button className="hurt" onClick={() => { voice.current.stop(); setPaused('hurt') }} disabled={!!paused}>This hurts, stop</button><button onClick={() => { voice.current.stop(); setPaused('pause') }} disabled={!!paused}>Pause</button></div>
    </aside>
  </div>
}
