import { describe, expect, it } from 'vitest'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { addSet, begin, between, dayOf, doneOn, due, formChange, isDone, leaveOut, markOf, minutes, setsDone, setsOf, shift, STARTER, streak, tick, type Days, type Programme } from './daily'

const D0 = '2026-03-02', it4 = (ids: ExerciseId[]) => ids.map(id => ({ id, why: '' })), none = new Set<string>()
const plan = begin([], it4(['kneeToWall', 'wallAngel', 'gobletSquat', 'hinge']), D0, false)
const on = (...n: number[]) => n.reduce<Days>((d, k) => tick(tick(d, shift(D0, k), 'kneeToWall'), shift(D0, k), 'wallAngel'), {})
const now = (n: Days, today: number, p: Programme[] = plan, w = none) => streak(p, n, w, shift(D0, today)).now

describe('days', () => {
  it('uses the local day and survives clock changes and month ends', () => {
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05'); expect(dayOf(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
    expect(shift('2026-02-28', 1)).toBe('2026-03-01'); expect(shift('2026-01-01', -1)).toBe('2025-12-31')
    for (let d = '2026-01-01', n = 0; n < 400; n++, d = shift(d, 1)) { expect(between(d, shift(d, 1))).toBe(1); expect(between('2026-01-01', d)).toBe(n) }
  })
})
describe('what is due', () => {
  it('puts strength work on three days a week, never two in a row', () => {
    const strong = Array.from({ length: 28 }, (_, i) => due(plan, shift(D0, i)).some(x => x.id === 'gobletSquat'))
    expect(strong.filter(Boolean).length).toBe(12); expect(strong.some((s, i) => s && strong[i + 1])).toBe(false)
    expect(Array.from({ length: 7 }, (_, i) => due(plan, shift(D0, i)).some(x => x.id === 'kneeToWall')).every(Boolean)).toBe(true)
  })
  it('leaves out one-leg work for unsteady people, and whatever hurt', () => {
    expect(due(begin([], it4(['singleLeg', 'stepDown', 'miniSquat', 'hinge']), D0, true), D0).map(x => x.id)).toEqual(['hinge'])
    const p = leaveOut(plan, 'wallAngel', true)
    expect(due(p, D0).map(x => x.id)).not.toContain('wallAngel'); expect(due(leaveOut(p, 'wallAngel', false), D0).length).toBe(4)
  })
  it('gives nothing before the plan began', () => expect(due(plan, shift(D0, -1))).toEqual([]))
  it('understands every dose', () => { for (const id of Object.keys(EXERCISES) as ExerciseId[]) { expect(setsOf(id), id).toBeGreaterThan(1); expect(EXERCISES[id].dose, id).toMatch(/daily|3 days a week/); expect(minutes(it4([id])), id).toBeLessThan(9) } expect(minutes(STARTER)).toBeLessThan(25) })
})
describe('recording', () => {
  it('needs both sides, a real attempt, and keeps form', () => {
    let d = addSet({}, D0, 'kneeToWall', 'L', { done: 12, missed: 0, target: 12 })
    expect(isDone('kneeToWall', d[D0].kneeToWall)).toBe(false)
    d = addSet(d, D0, 'kneeToWall', 'R', { done: 3, missed: 5, target: 12 })
    expect(setsDone('kneeToWall', d[D0].kneeToWall)).toBe(1); expect(d[D0].kneeToWall).toMatchObject({ good: 15, bad: 5 })
    expect(addSet({}, D0, 'gobletSquat', 'L', { done: 1, missed: 1, target: 8 })).toEqual({})
    expect(doneOn(tick(tick({}, D0, 'clamshell'), D0, 'clamshell'), D0)).toEqual([])
  })
  it('puts workouts, single exercises and the plan together', () => {
    const at = (day: string) => new Date(`${day}T10:00`).toISOString(), set = (o: object) => ({ move: 'squat' as const, done: 8, target: 8, weight: 0, unit: 'kg' as const, ...o })
    const d = addSet({}, D0, 'squat', 'L', { done: 2, missed: 6, target: 8 }), later = shift(D0, 3)
    expect(formChange(d, [{ date: at(D0), sets: [set({ done: 6, missed: 2 })] }, { date: at(later), sets: [set({ done: 6, missed: 0 }), set({ done: 1, missed: 1 }), set({ move: 'plank', done: 30, target: 30, missed: 0 })] }]))
      .toEqual([{ id: 'squat', times: 2, first: { day: D0, share: 50 }, last: { day: later, share: 100 } }, { id: 'plank', times: 1, first: { day: later, share: 100 }, last: { day: later, share: 100 } }])
    expect(formChange({}, [{ date: at(D0), sets: [set({ clean: 6 })] }])[0].first.share).toBe(75)
    expect(formChange({}, [{ date: at(D0), sets: [set({})] }])).toEqual([])
    expect(doneOn(d, D0)).toEqual(['squat'])
  })
  it('shows how form changed', () => {
    const d = addSet(addSet({}, D0, 'gobletSquat', 'L', { done: 4, missed: 4, target: 8 }), shift(D0, 2), 'gobletSquat', 'L', { done: 8, missed: 0, target: 8 })
    expect(formChange(d)[0]).toMatchObject({ id: 'gobletSquat', times: 2, first: { share: 50 }, last: { share: 100 } })
  })
})
describe('streak', () => {
  it('counts days, and today does not break it before it is over', () => { expect(now(on(0, 1, 2), 2)).toBe(3); expect(now(on(0, 1, 2), 3)).toBe(3); expect(now({}, 0)).toBe(0) })
  it('forgives one missed day a week, not two', () => {
    expect(now(on(0, 1, 3, 4), 4)).toBe(4); expect(now(on(0, 1, 4), 4)).toBe(1); expect(now(on(0, 2, 4, 5), 5)).toBe(2)
    expect(now(on(0, 1, 3, 4, 5, 6, 7, 8, 10), 10)).toBe(9)
    expect(now(on(0, 1), 9)).toBe(0)
  })
  it('one exercise is not enough, unless only one is due', () => {
    expect(now(tick({}, shift(D0, 1), 'kneeToWall'), 1)).toBe(0)
    expect(now(tick(tick({}, shift(D0, 1), 'kneeToWall'), shift(D0, 1), 'wallAngel'), 1)).toBe(1)
    expect(now(tick({}, D0, 'kneeToWall'), 0, begin([], it4(['kneeToWall']), D0, false))).toBe(1)
  })
  it('starting a plan never takes away a day already earned', () => {
    const d = tick({}, D0, 'squat' as ExerciseId)
    expect(streak([], d, none, D0).now).toBe(1)
    expect(now(d, 0)).toBe(1); expect(now(d, 1)).toBe(1)
  })
  it('rest days never break it', () => {
    const p = begin([], it4(['gobletSquat', 'hinge']), D0, false)
    const d = [0, 2, 4, 7].reduce<Days>((a, k) => tick(tick(a, shift(D0, k), 'gobletSquat'), shift(D0, k), 'hinge'), {})
    expect(now(d, 8, p)).toBe(4); expect(markOf(p, d, none, shift(D0, 1), shift(D0, 8))).toBe('rest')
  })
  it('a workout counts, and a new plan keeps the streak and the best', () => {
    expect(now(on(0, 1), 2, plan, new Set([shift(D0, 2)]))).toBe(3)
    const p = begin(plan, it4(['bridge', 'clamshell']), shift(D0, 3), false)
    expect(p.length).toBe(2); expect(now(on(0, 1, 2), 3, p)).toBe(3)
    expect(streak(plan, on(0, 1, 2, 3, 8), none, shift(D0, 8))).toMatchObject({ now: 1, best: 4 })
  })
})
