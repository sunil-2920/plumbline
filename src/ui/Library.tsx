import { Bar } from './Bar'
import { useState } from 'react'
import { EXERCISES, type Area, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { INFO, MOVES, type CoachId, type MoveId } from '../workout/moves'
import { doseOf } from './ExerciseRow'
import { Poster } from './Stage'
import { areaTone } from './tone'

const AREAS: [Area, string][] = [['neck', 'Neck'], ['shoulder', 'Shoulders'], ['trunk', 'Back and core'], ['hip', 'Hips'], ['knee', 'Knees'], ['ankle', 'Ankles']]
/** The title of the Train tab, with its two halves beside it. */
export const TrainHead = ({ on }: { on: 'train' | 'exercises' }) => <Bar title="Train"><nav className="sub" aria-label="Train"><a href="#/train" aria-current={on === 'train' ? 'page' : undefined}>Workout</a><a href="#/exercises" aria-current={on === 'exercises' ? 'page' : undefined}>Exercises</a></nav></Bar>

export function Library() {
  const [area, setArea] = useState<Area | null>(null)
  const all = ([...Object.keys(MOVES) as MoveId[], ...Object.keys(EXERCISES) as ExerciseId[]] as CoachId[]).filter(id => !area || INFO[id].areas.includes(area))
  const live = all.filter(isCoached), rest = all.filter(id => !isCoached(id))
  return <><TrainHead on="exercises" /><main className="page library">
    <div className="filters" role="group" aria-label="Body area"><button aria-pressed={!area} onClick={() => setArea(null)}>All</button>{AREAS.map(([a, n]) => <button key={a} className={areaTone(a)} aria-pressed={area === a} onClick={() => setArea(a)}>{n}</button>)}</div>
    {live.length > 0 && <section><h2>Coached on camera</h2><p className="under">It counts, watches your form and tells you what to fix.</p><div className="posters">{live.map(id => <Poster key={id} id={id} note={doseOf(id)} />)}</div></section>}
    {rest.length > 0 && <section><h2>On your own</h2><p className="under">Follow the 3D person and the steps. The camera can’t judge these fairly.</p><div className="posters">{rest.map(id => <Poster key={id} id={id} note={doseOf(id)} />)}</div></section>}
  </main></>
}
