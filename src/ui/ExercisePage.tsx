import { COACHED, isCoached } from '../coach/coach'
import type { ExerciseId } from '../analysis/exercises'
import { GEAR } from '../plan/dose'
import { INFO, type CoachId } from '../workout/moves'
import { ExerciseSteps } from './ExerciseSteps'
import { CoachPick } from './CoachPick'
import { Figure, likeOf } from './Figure'
import { Scene3D } from './Stage'
import { toneOf } from './tone'

export interface PlanState { why: string; done: boolean; ticked: boolean; out: boolean; onTick: () => void; onOut: (out: boolean) => void }

export function ExercisePage({ id, plan, onCoach, onGuide, onBack }: { id: CoachId; /** Only when it belongs to the daily plan. */ plan?: PlanState; onCoach: () => void; /** One the camera can’t judge: a voice and a timer lead it. */ onGuide: () => void; onBack: () => void }) {
  const x = INFO[id], live = isCoached(id)
  return <main className="page exercise"><Scene3D className={`${toneOf(id)} bleed`}><button className="round" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button><CoachPick />
      <Figure detail id={likeOf(id)} exercise={id} label={`Demonstration: ${x.name}`} /></Scene3D>
    <div className="sheet"><h1>{x.name}</h1><p className="facts"><span>{x.dose}</span><span>{live ? 'Coached on camera' : 'Voice and timer'}</span>{GEAR[id as ExerciseId] && <span>Needs {GEAR[id as ExerciseId]}</span>}</p>
    <div className="dock"><button className="go" onClick={live ? onCoach : onGuide}>{live ? 'Coach me on camera' : 'Start with voice and timer'}</button>
      {plan && !plan.out && (!plan.done || plan.ticked) && <button aria-pressed={plan.ticked} onClick={plan.onTick}>{plan.ticked ? 'Done today. Undo' : live ? 'Did it without the camera' : 'Already did it'}</button>}</div>
    <div className="how"><ExerciseSteps bare id={id} /></div>
    {plan && <p><b>Chosen because:</b> {plan.why.charAt(0).toLowerCase() + plan.why.slice(1)}.</p>}
    {live && <details className="more"><summary>What the camera can’t check</summary><p>{COACHED[id]!.blind}</p></details>}
    {plan && <p><button onClick={() => plan.onOut(!plan.out)}>{plan.out ? 'Put back in my plan' : 'Hurts or doesn’t suit me: leave it out'}</button></p>}
    </div></main>
}
