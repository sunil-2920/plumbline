import { COACHED, isCoached } from '../coach/coach'
import type { ExerciseId } from '../analysis/exercises'
import { GEAR } from '../plan/dose'
import { INFO, type CoachId } from '../workout/moves'
import { ExerciseSteps } from './ExerciseSteps'
import { CoachPick } from './CoachPick'
import { Figure, likeOf } from './Figure'
import { Mast } from './Stage'

export interface PlanState { why: string; done: boolean; ticked: boolean; out: boolean; onTick: () => void; onOut: (out: boolean) => void }

export function ExercisePage({ id, plan, onCoach, onBack }: { id: CoachId; /** Only when it belongs to the daily plan. */ plan?: PlanState; onCoach: () => void; onBack: () => void }) {
  const x = INFO[id], live = isCoached(id)
  return <main className="page exercise"><Mast className="bleed"><button className="round" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button><CoachPick />
      <Figure detail id={likeOf(id)} exercise={id} label={`Demonstration: ${x.name}`} /></Mast>
    <div className="sheet"><h1>{x.name}</h1><p className="facts"><span>{x.kind}</span><span>{x.dose}</span>{live && <span>Coached live</span>}{GEAR[id as ExerciseId] && <span>You need {GEAR[id as ExerciseId]}</span>}</p>
    <div className="dock">{live && <button className="go" onClick={onCoach}>Coach me on camera</button>}
      {plan && !plan.out && (!plan.done || plan.ticked) && <button className={live || plan.ticked ? '' : 'go'} aria-pressed={plan.ticked} onClick={plan.onTick}>{plan.ticked ? 'Done today. Undo' : live ? 'Did it without the camera' : 'Mark done'}</button>}</div>
    <div className="how"><ExerciseSteps bare id={id} /></div>
    {plan && <p><b>Chosen because:</b> {plan.why.charAt(0).toLowerCase() + plan.why.slice(1)}.</p>}
    {live && <p className="quiet"><b>The camera can’t check everything.</b> {COACHED[id]!.blind}</p>}
    {plan && <p><button onClick={() => plan.onOut(!plan.out)}>{plan.out ? 'Put back in my plan' : 'Hurts or doesn’t suit me: leave it out'}</button></p>}
    </div></main>
}
