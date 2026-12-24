import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'

/** Seconds for one slow repetition of the exercises the camera does not coach. */
const PACE: Partial<Record<ExerciseId, number>> = { bandWalk: 3, clamshell: 4, deadBug: 5, wallSlide: 5, thoracic: 7, chinTuck: 7, bandRotation: 4, hipSwitch: 5, bridge: 6, openBook: 7, marching: 4 }
/** Left and right take turns inside the set, so it is not split in two. */
const TURNS: ExerciseId[] = ['deadBug', 'hipSwitch', 'marching']
/** What to have within reach. */
export const GEAR: Partial<Record<ExerciseId, string>> = {
  kneeToWall: 'a wall', calfStretch: 'a wall', gobletSquat: 'a firm chair', bandWalk: 'a light band', clamshell: 'a mat', stepDown: 'a low step', hipFlexor: 'a cushion', deadBug: 'a mat', wallSlide: 'a wall', latStretch: 'a firm chair', thoracic: 'a firm chair',
  doorway: 'a doorway', bandRotation: 'a light band', hamStretch: 'a low step', hipSwitch: 'a mat', figure4: 'a mat', bridge: 'a mat', openBook: 'a mat', neckStretch: 'a firm chair', splitSquat: 'a firm chair', miniSquat: 'a high seat', towel: 'a towel', wallAngel: 'a wall', marching: 'a wall', singleLeg: 'a wall',
}
const FLOOR: ExerciseId[] = ['clamshell', 'hipFlexor', 'deadBug', 'latStretch', 'hipSwitch', 'figure4', 'bridge', 'openBook']

export interface Dose { sets: number; /** Done once for each side. */ sides: boolean; /** Seconds to hold. */ hold?: number; reps?: number; /** Seconds for each repetition. */ pace: number }
/** The written dose as numbers. */
export function doseShape(id: ExerciseId): Dose {
  const d = EXERCISES[id].dose, turns = TURNS.includes(id), each = /each (side|way)/.test(d), sets = Number(/^(\d+) (?:sets|holds)/.exec(d)?.[1] ?? 1)
  if (/^\d+ holds/.test(d)) return { sets, sides: each, hold: Number(/(\d+) s\b/.exec(d)![1]), pace: 1 }
  return { sets, sides: each && !turns, reps: Number(/sets of (\d+)/.exec(d)![1]) * (turns && each ? 2 : 1), pace: PACE[id] ?? 4 }
}
/** Seconds for one set, both sides. */
export const setSeconds = (id: ExerciseId) => { const d = doseShape(id); return (d.hold ?? d.reps! * d.pace) * (d.sides ? 2 : 1) }

export interface Step { id: ExerciseId; coached: boolean; side: 'L' | 'R'; /** Which set of the day, from 1. */ n: number; of: number; /** The last part of its set, so a rest follows. */ ends: boolean }
/** Camera exercises first, so the phone only moves once. Then standing ones, then the floor. */
const place = (id: ExerciseId) => (isCoached(id) ? 0 : FLOOR.includes(id) ? 2 : 1)
/** Everything still to do today, in order. `done` is how many sets are already finished. */
export function stepsFor(ids: ExerciseId[], done: (id: ExerciseId) => number): Step[] {
  return [...ids].sort((a, b) => place(a) - place(b)).flatMap(id => {
    const { sets, sides } = doseShape(id), coached = isCoached(id), from = Math.min(sets, done(id))
    // Exercises on a timer handle both sides themselves.
    return Array.from({ length: sets - from }, (_, i) => (coached && sides ? ['L', 'R'] as const : ['L'] as const).map((side, k, all): Step => ({ id, coached, side, n: from + i + 1, of: sets, ends: k === all.length - 1 }))).flat()
  })
}
/** Everything to fetch before starting, each thing once. */
export const gearFor = (ids: ExerciseId[]) => [...new Set(ids.flatMap(id => GEAR[id] ?? []))]
/** Seconds of rest before the next step: longer for a new exercise, longest when the phone has to move. */
export const restBefore = (was: Step, next: Step) => (was.coached && !next.coached ? 45 : was.id !== next.id ? 30 : 20)
