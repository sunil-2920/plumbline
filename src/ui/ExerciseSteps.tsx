import { useEffect, useRef, useState } from 'react'
import { INFO, type CoachId } from '../workout/moves'
import { Figure, likeOf } from './Figure'
import { Voice } from './voice'

/** A 3D demonstration, written steps, plus a spoken timer for stretches that are held. */
export function ExerciseSteps({ id, bare }: { id: CoachId; /** The demonstration is already on the page. */ bare?: boolean }) {
  const x = INFO[id], hold = Number(/holds of (?:up to )?(\d+) s/.exec(x.dose)?.[1] ?? 0)
  const [end, setEnd] = useState(0), [left, setLeft] = useState(0)
  const voice = useRef(new Voice())
  useEffect(() => { const v = voice.current; return () => v.stop() }, [])
  useEffect(() => {
    if (!end) return
    const t = setInterval(() => {
      const l = Math.ceil((end - Date.now()) / 1000)
      setLeft(Math.max(0, l))
      if (l <= 0) { voice.current.say('Done, relax'); setEnd(0) }
    }, 200)
    return () => clearInterval(t)
  }, [end])
  return <>{!bare && <Figure detail id={likeOf(id)} exercise={id} label={`Demonstration: ${x.name}`} />}<ol>{x.steps.map(s => <li key={s}>{s}</li>)}</ol><p><b>You should feel:</b> {x.feel}</p>
    {hold > 0 && <p><button onClick={() => { if (end) { setEnd(0); voice.current.stop() } else { setLeft(hold); setEnd(Date.now() + hold * 1000); voice.current.say(`Hold for ${hold} seconds`) } }}>{end ? `Stop timer, ${left} s left` : `Start a ${hold} s timer`}</button></p>}</>
}
