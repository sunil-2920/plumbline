import { INFO, type CoachId } from '../workout/moves'
import { Figure, likeOf } from './Figure'
import { hueOf } from './Stage'

export const doseOf = (id: CoachId) => INFO[id].dose.replace(/, (daily|3 days a week)$/, '')
/** A still of the 3D person. */
export const Thumb = ({ id }: { id: CoachId }) => <span className={`thumb ${hueOf(id)}`} aria-hidden="true"><Figure still id={likeOf(id)} exercise={id} label="" /></span>

/** One exercise in a list. The whole row opens its page. */
export function ExerciseRow({ id, note, done }: { id: CoachId; note?: string; done?: boolean }) {
  return <li className={done ? 'ok' : ''}><a className="exrow" href={`#/exercise/${id}`}><Thumb id={id} />
    <span className="extext"><b>{INFO[id].name}</b><small>{note ?? doseOf(id)}</small></span>
    {done ? <span className="tickmark"><svg viewBox="0 0 24 24" aria-label="Done" role="img"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span> : <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>}</a></li>
}
