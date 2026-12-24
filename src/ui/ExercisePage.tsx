import { COACHED, isCoached } from '../coach/coach'
import { INFO, type CoachId } from '../workout/moves'
import { ExerciseSteps } from './ExerciseSteps'

export interface PlanState { why: string; done: boolean; ticked: boolean; out: boolean; onTick: () => void; onOut: (out: boolean) => void }

export function ExercisePage({ id, plan, onCoach, onBack }: { id: CoachId; /** Only when it belongs to the daily plan. */ plan?: PlanState; onCoach: () => void; onBack: () => void }) {
  const x = INFO[id], live = isCoached(id)
  return <main className="page exercise"><button className="link back" onClick={onBack}>Back</button>
    <h1>{x.name}</h1><p className="lede">{x.kind}. {x.dose}</p>
    <div className="bar2">{live && <button className="primary" onClick={onCoach}>Coach me on camera</button>}
      {plan && !plan.out && (!plan.done || plan.ticked) && <button className={live || plan.ticked ? '' : 'primary'} aria-pressed={plan.ticked} onClick={plan.onTick}>{plan.ticked ? 'Done today. Undo' : live ? 'Did it without the camera' : 'Mark done'}</button>}</div>
    <div className={live ? 'how' : ''}><ExerciseSteps id={id} /></div>
    {plan && <p><b>Chosen because:</b> {plan.why.charAt(0).toLowerCase() + plan.why.slice(1)}.</p>}
    {live && <p className="quiet"><b>The camera can’t check everything.</b> {COACHED[id]!.blind}</p>}
    {plan && <p><button onClick={() => plan.onOut(!plan.out)}>{plan.out ? 'Put back in my plan' : 'Hurts or doesn’t suit me: leave it out'}</button></p>}
  </main>
}
