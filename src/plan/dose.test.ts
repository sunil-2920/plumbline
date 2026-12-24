import { describe, expect, it } from 'vitest'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { partsOf } from '../ui/GuideStage'
import { addSet, addTimed, isDone, isFull, setsDone } from './daily'
import { doseShape, gearFor, restBefore, stepsFor } from './dose'

const ALL = Object.keys(EXERCISES) as ExerciseId[]
describe('the guided session', () => {
  it('reads every written dose', () => { for (const id of ALL) { const d = doseShape(id); expect(d.sets, id).toBeGreaterThan(1); expect((d.hold ?? 0) + (d.reps ?? 0), id).toBeGreaterThan(5) }
    expect(doseShape('calfStretch')).toMatchObject({ sets: 3, sides: true, hold: 30 }); expect(doseShape('chinTuck')).toMatchObject({ sets: 2, reps: 10 }); expect(doseShape('deadBug')).toMatchObject({ reps: 16, sides: false }) })
  it('puts camera exercises first and floor exercises last, and skips what is done', () => {
    const s = stepsFor(['bridge', 'chinTuck', 'stepDown'], id => (id === 'stepDown' ? 1 : 0))
    expect(s.map(x => `${x.id}${x.n}${x.side}`)).toEqual(['stepDown2L', 'stepDown2R', 'chinTuck1L', 'chinTuck2L', 'bridge1L', 'bridge2L', 'bridge3L'])
    expect(s.slice(0, 3).map(x => x.ends)).toEqual([false, true, true]); expect(restBefore(s[1], s[2])).toBe(45); expect(restBefore(s[2], s[3])).toBe(20)
    expect(stepsFor(['chinTuck'], () => 9)).toEqual([])
  })
  it('asks for each thing once', () => { expect(gearFor(['stepDown', 'hamStretch', 'sideStretch'])).toEqual(['a low step']) })
  it('leads both sides of every timed exercise', () => { for (const id of ALL.filter(x => !isCoached(x))) { const p = partsOf(id, 1); expect(p.filter(x => x.work), id).toHaveLength(doseShape(id).sides ? 2 : 1); expect(p[0].secs, id).toBeGreaterThan(8) } })
  it('needs every set for a tick, but one for the streak', () => {
    let d = addTimed({}, '2026-01-01', 'chinTuck'); const on = () => d['2026-01-01'].chinTuck
    expect([isDone('chinTuck', on()), isFull('chinTuck', on())]).toEqual([true, false]); d = addTimed(d, '2026-01-01', 'chinTuck'); expect(isFull('chinTuck', on())).toBe(true)
  })
  it('keeps the easier version out of the form history', () => { const d = addSet({}, '2026-01-01', 'gobletSquat', 'L', { done: 5, missed: 0, target: 5 }, true)['2026-01-01'].gobletSquat; expect(d).toMatchObject({ good: 0, bad: 0 }); expect(setsDone('gobletSquat', d)).toBe(1) })
})
