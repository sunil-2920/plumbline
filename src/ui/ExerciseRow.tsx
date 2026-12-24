import { INFO, type CoachId } from '../workout/moves'
import { Figure, likeOf } from './Figure'
import { toneOf } from './tone'

export const doseOf = (id: CoachId) => INFO[id].dose.replace(/, (daily|3 days a week)$/, '')
/** A still of the 3D person. */
export const Thumb = ({ id }: { id: CoachId }) => <span className={`thumb ${toneOf(id)}`} aria-hidden="true"><Figure still id={likeOf(id)} exercise={id} label="" /></span>

