import { useState } from 'react'
import { EXERCISES, type Area, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { INFO, MOVES, type CoachId, type MoveId } from '../workout/moves'
import { doseOf } from './ExerciseRow'
import { Mast, Poster } from './Stage'

const AREAS: [Area, string][] = [['neck', 'Neck'], ['shoulder', 'Shoulders'], ['trunk', 'Back and core'], ['hip', 'Hips'], ['knee', 'Knees'], ['ankle', 'Ankles']]
export const TrainTabs = ({ on }: { on: 'train' | 'exercises' }) => <nav className="sub" aria-label="Train"><a href="#/train" aria-current={on === 'train' ? 'page' : undefined}>Workout</a><a href="#/exercises" aria-current={on === 'exercises' ? 'page' : undefined}>Exercises</a></nav>

export function Library() {
  const [area, setArea] = useState<Area | null>(null)
  const all = ([...Object.keys(MOVES) as MoveId[], ...Object.keys(EXERCISES) as ExerciseId[]] as CoachId[]).filter(id => !area || INFO[id].areas.includes(area))
  const live = all.filter(isCoached), rest = all.filter(id => !isCoached(id))
  return <main className="page"><Mast className="plain"><h1>Train</h1><TrainTabs on="exercises" />
    <div className="presets slide-x" role="group" aria-label="Body area"><button aria-pressed={!area} onClick={() => setArea(null)}>All</button>{AREAS.map(([a, n]) => <button key={a} aria-pressed={area === a} onClick={() => setArea(a)}>{n}</button>)}</div></Mast>
    {live.length > 0 && <><h2>Coached on camera</h2><p>The app counts, watches your form and tells you what to fix.</p><div className="posters">{live.map(id => <Poster key={id} id={id} note={doseOf(id)} />)}</div></>}
    {rest.length > 0 && <><h2>On your own</h2><p>Follow the 3D person and the steps. The camera can’t judge these fairly, because you lie down, stand close to something or move very little.</p><div className="posters">{rest.map(id => <Poster key={id} id={id} note={doseOf(id)} />)}</div></>}
  </main>
}
