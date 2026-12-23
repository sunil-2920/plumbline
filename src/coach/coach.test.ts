import { describe, expect, it } from 'vitest'
import type { ExerciseId } from '../analysis/exercises'
import { CheckRunner, type Status } from '../analysis/runner'
import { FrameSmoother } from '../pose/oneEuro'
import { LM, type Frame, type Side } from '../pose/types'
import { HEALTHY, type Body } from '../sim/body'
import { COACHED, makeCoach } from './coach'
import { simulateExercise } from './sim'

function play(id: ExerciseId, side: Side, body: Body, change?: (f: Frame, sec: number) => Frame, max = 200000) {
  const c = makeCoach(id, side), run = new CheckRunner(c.check, 300), sm = new FrameSmoother(), said: string[] = []
  let go = 0, s: Status | undefined
  for (let t = 1; t < max; t += 33) {
    const sec = go ? (t - go) / 1000 : -1
    let f = { ...simulateExercise(id, side, sec, body, 1280, 720, 2), t }
    if (change) f = change(f, sec)
    s = run.update(t, sm.next(run.prepare(f)))
    if (s.phase === 'record' && !go) go = t + 400
    if (s.say) said.push(s.say)
    if (s.phase === 'done') break
  }
  return { sum: c.summary(), said, status: s!, run }
}
const ALL = Object.keys(COACHED) as ExerciseId[]
const GOOD: Body = { ...HEALTHY, slKnee: 1, slSway: 3, lungeLean: 6 }

describe('good form', () => {
  it.each(ALL.flatMap(id => (COACHED[id]!.sides ? ['L', 'R'] as const : ['L'] as const).map(s => [id, s] as const)))('%s %s is completed with no corrections', (id, s) => {
    const { sum, said, status } = play(id, s, GOOD)
    expect(status.phase).toBe('done'); expect(sum.done).toBe(sum.target); expect(sum.tips).toEqual([]); expect(sum.clean).toBeGreaterThanOrEqual(sum.target - 1)
    expect(said.filter(x => !/^\d+(\. Good)?$|Halfway/.test(x))).toEqual([])
  })
})

describe('bad form is caught, named and corrected', () => {
  it.each([
    ['gobletSquat', 'L', { trunk: 66 }, 'trunk'],
    ['splitSquat', 'R', { lungeLean: 38 }, 'trunk'], ['miniSquat', 'L', { slKnee: 12 }, 'knee'], ['miniSquat', 'R', { slSway: 20 }, 'sway'],
    ['stepDown', 'R', { slKnee: 12 }, 'knee'], ['wallAngel', 'L', { armL: 120 }, 'left'], ['wallAngel', 'L', { armR: 120 }, 'right'],
  ] as [ExerciseId, Side, Partial<Body>, string][])('%s %s %o', (id, s, bad, fault) => {
    const { sum, said } = play(id, s, { ...GOOD, ...bad })
    expect(sum.tips.map(t => t.id)).toEqual([fault]); expect(sum.tips[0].count).toBeGreaterThanOrEqual(sum.target - 1); expect(sum.clean).toBeLessThanOrEqual(1)
    const cue = COACHED[id]!.faults.find(f => f.id === fault)!.cue
    expect(said.some(x => x.includes(cue))).toBe(true)
    expect(sum.easier).toBeTruthy()
  })
  it('heel lifting in knee-to-wall', () => {
    const lift = (f: Frame) => { const a = Math.max(0, f.pts[LM.kneeL].y - 505); return { ...f, pts: f.pts.map((p, i) => i === LM.heelL ? { ...p, y: p.y - a * 1.8 } : i === LM.ankleL || i === LM.kneeL ? { ...p, y: p.y - a * 1.3 } : p) } }
    expect(play('kneeToWall', 'L', { ...GOOD, ankleMax: 46 }, lift).sum.tips.map(t => t.id)).toEqual(['heel'])
  })
  it('a hinge that turns into a squat', () => {
    let top = Infinity
    const bend = (f: Frame) => { top = Math.min(top, f.pts[LM.shoulderL].y); const d = (f.pts[LM.shoulderL].y - top) * 1.2; return { ...f, pts: f.pts.map((p, i) => i === 25 || i === 26 ? { ...p, x: p.x - d } : p) } }
    expect(play('hinge', 'L', GOOD, bend).sum.tips.map(t => t.id)).toContain('knee')
  })
  it('only the bad repetitions are counted as bad', () => {
    const { sum } = play('gobletSquat', 'L', GOOD, (f, sec) => {
      if (sec < 0 || Math.floor(sec / 3.4) >= 3) return f
      return { ...simulateExercise('gobletSquat', 'L', sec, { ...GOOD, trunk: 66 }), t: f.t }
    })
    expect(sum).toMatchObject({ done: 8, clean: 5 }); expect(sum.tips[0].count).toBe(3); expect(sum.easier).toBeUndefined()
  })
})

describe('good manners', () => {
  it('does not repeat a correction more than once every few seconds', () => {
    const { said } = play('singleLeg', 'L', GOOD, (f, sec) => sec < 1 ? f : { ...f, pts: f.pts.map((p, i) => i === 11 || i === 12 ? { ...p, x: p.x + 45 } : p) })
    expect(said.filter(x => x === 'Stand tall').length).toBeLessThanOrEqual(3)
  })
  it('ignores a wobble shorter than a third of a second', () => {
    const { sum } = play('singleLeg', 'L', GOOD, (f, sec) => sec > 5 && sec < 5.15 ? { ...f, pts: f.pts.map((p, i) => i === 11 || i === 12 ? { ...p, x: p.x + 45 } : p) } : f)
    expect(sum.tips).toEqual([])
  })
  it('pauses the hold when the foot comes down, and does not count that time', () => {
    const { sum, said } = play('singleLeg', 'L', { ...GOOD, hold: 8 }, undefined, 45000)
    expect(sum.done).toBeGreaterThanOrEqual(7); expect(sum.done).toBeLessThanOrEqual(9); expect(said).toContain('Lift your other foot')
  })
  it('asks for the foot to be lifted instead of counting two-legged squats', () => {
    const { sum, said } = play('miniSquat', 'L', GOOD, f => ({ ...f, pts: f.pts.map((p, i) => i === LM.ankleR ? { ...p, y: f.pts[LM.ankleL].y } : p) }), 25000)
    expect(sum.done).toBe(0); expect(said).toContain('Lift your other foot first')
  })
  it('standing still counts nothing', () => expect(play('gobletSquat', 'L', GOOD, (f) => ({ ...simulateExercise('gobletSquat', 'L', -1, GOOD, 1280, 720, 3), t: f.t }), 30000).sum.done).toBe(0))
})
