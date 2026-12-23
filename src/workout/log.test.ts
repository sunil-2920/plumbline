import { beforeEach, describe, expect, it, vi } from 'vitest'
import { advice, DEFAULT_PLAN, lastTime, loadPlan, removeSession, saveSession, savePlan, sessions, setText, type LoggedSet } from './log'

const set = (o: Partial<LoggedSet> = {}): LoggedSet => ({ move: 'squat', done: 8, target: 8, clean: 8, weight: 40, unit: 'kg', ...o })
beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }) })

describe('log', () => {
  it('saves each set into one session, and removes it', () => {
    saveSession({ date: 'a', sets: [set()] }); saveSession({ date: 'a', sets: [set(), set({ done: 7 })] }); saveSession({ date: 'b', sets: [set({ move: 'curl' })] })
    expect(sessions().map(s => s.sets.length)).toEqual([2, 1])
    expect(lastTime(sessions(), 'squat')?.date).toBe('a'); expect(lastTime(sessions(), 'press')).toBeUndefined()
    expect(removeSession('a').map(s => s.date)).toEqual(['b'])
  })
  it('survives damaged storage', () => {
    localStorage.setItem('plumbline.workouts', '{oops'); localStorage.setItem('plumbline.workoutPlan', '{"rest":"x","moves":{"squat":{"sets":99,"weight":-5}}}')
    expect(sessions()).toEqual([]); const p = loadPlan(); expect(p.rest).toBe(15); expect(p.moves.squat).toMatchObject({ sets: 8, weight: 0 }); expect(p.moves.curl).toEqual(DEFAULT_PLAN.moves.curl)
  })
  it('keeps the plan', () => { savePlan({ ...DEFAULT_PLAN, unit: 'lb', rest: 60 }); expect(loadPlan()).toMatchObject({ unit: 'lb', rest: 60 }) })
  it('describes sets', () => { expect(setText(set())).toBe('8 at 40 kg'); expect(setText(set({ move: 'plank', done: 30, weight: 0 }))).toBe('30 s') })
})
describe('advice', () => {
  it('suggests a small step only after complete, clean sets', () => {
    expect(advice('squat', [set(), set()])).toContain('42.5 kg'); expect(advice('press', [set({ weight: 20 }), set({ weight: 20 })])).toContain('21 kg')
    expect(advice('pushup', [set({ weight: 0 }), set({ weight: 0 })])).toContain('10 reps'); expect(advice('plank', [set({ weight: 0, target: 30, done: 30, clean: 30 }), set({ weight: 0, target: 30, done: 30, clean: 30 })])).toContain('35 s')
  })
  it('never suggests more after poor form or a short set', () => {
    expect(advice('squat', [set({ clean: 3 }), set({ clean: 4 })])).toContain('same weight or less'); expect(advice('squat', [set(), set({ done: 5, clean: 5 })])).toContain('repeat it')
    expect(advice('squat', [set({ clean: 6 }), set({ clean: 6 })])).toContain('Repeat this'); expect(advice('squat', [])).toBe('')
  })
})
