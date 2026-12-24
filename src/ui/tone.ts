import type { Area } from '../analysis/exercises'
import { INFO, type CoachId } from '../workout/moves'

/** Each body area has its own backdrop, so an exercise is recognised by its colour everywhere in the app. */
const area = (id: CoachId): Area => (id === 'plank' ? 'trunk' : INFO[id].areas[0]) // a plank loads the shoulders, but people do it for the core
export const toneOf = (id: CoachId) => `tone t-${area(id)}`
export const areaTone = (a: Area) => `tone t-${a}`
