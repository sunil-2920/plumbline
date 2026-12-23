import type { CoachId as ExerciseId } from '../workout/moves'
import type { Frame, Side } from '../pose/types'
import { simulate, type Body, type V } from '../sim/body'
import { COACHED } from './coach'

/** A made-up person doing an exercise: repetitions repeat, stretches are held. */
export function simulateExercise(id: ExerciseId, side: Side, sec: number, b: Body, w = 1280, h = 720, noise = 0): Frame & { world: V[] } {
  const like = COACHED[id]!.like(side)
  let t = sec, body = b
  if (sec > 0) {
    if (/^(ankle|armsOut|fold)/.test(like)) { const c = sec % 6; t = c < 3 ? Math.max(0.001, c) : Math.max(0.001, 6 - c) }
    if (/^(sideBend|neck)$/.test(like)) t = Math.min(sec, 6.9)
  }
  if (side === 'R') body = { ...b, bendL: -b.bendR, neckL: -b.neckR }
  if (id === 'hinge') body = { ...body, fold: Math.min(b.fold, 50) }
  return { ...simulate(like, t, body, w, h, noise), t: sec * 1000 }
}
