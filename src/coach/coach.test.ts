import { describe, expect, it } from 'vitest'
import type { CoachId as ExerciseId } from '../workout/moves'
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
    let f: Frame = { ...simulateExercise(id, side, sec, body, 1280, 720, 2), t }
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
    expect(status.phase).toBe('done'); expect(sum.done).toBe(sum.target); expect(sum.tips).toEqual([]); expect(sum.missed).toBe(0)
    expect(said.filter(x => !/^\d+(\. Good)?$|Halfway/.test(x))).toEqual([])
  })
})

describe('bad form is caught, named and corrected', () => {
  it.each([
    ['gobletSquat', 'L', { trunk: 66 }, 'trunk'],
    ['splitSquat', 'R', { lungeLean: 38 }, 'trunk'], ['miniSquat', 'L', { slKnee: 12 }, 'knee'], ['miniSquat', 'R', { slSway: 20 }, 'sway'],
    ['stepDown', 'R', { slKnee: 12 }, 'knee'], ['wallAngel', 'L', { armL: 120 }, 'left'], ['wallAngel', 'L', { armR: 120 }, 'right'],
    ['squat', 'L', { trunk: 66 }, 'trunk'], ['pushup', 'L', { sag: 24 }, 'sag'], ['pushup', 'L', { sag: -36 }, 'pike'], ['rdl', 'L', { rdlKnee: 85 }, 'knee'], ['rdl', 'L', { barOut: 0.25 }, 'out'],
    ['press', 'L', { pressLag: 60 }, 'right'], ['curl', 'L', { curlSwing: 18 }, 'swing'], ['curl', 'L', { curlDrift: 45 }, 'drift'],
  ] as [ExerciseId, Side, Partial<Body>, string][])('%s %s %o', (id, s, bad, fault) => {
    const { sum, said } = play(id, s, { ...GOOD, ...bad })
    expect(sum.tips.map(t => t.id)).toEqual([fault]); expect(sum.done).toBe(0); expect(sum.missed).toBeGreaterThanOrEqual(5)
    const cue = COACHED[id]!.faults.find(f => f.id === fault)!.cue
    expect(said.some(x => x.includes(cue))).toBe(true)
    expect(sum.easier).toBeTruthy()
  })
  it('heel lifting in knee-to-wall', () => {
    const lift = (f: Frame) => { const a = Math.max(0, f.pts[LM.kneeL].y - 505); return { ...f, pts: f.pts.map((p, i) => i === LM.heelL ? { ...p, y: p.y - a * 2.6 } : i === LM.ankleL || i === LM.kneeL ? { ...p, y: p.y - a * 1.3 } : p) } }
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
    expect(sum).toMatchObject({ done: 8, missed: 3 }); expect(sum.tips[0].count).toBe(3); expect(sum.easier).toBeUndefined()
  })
})

describe('squat or hinge', () => {
  /** Someone doing one movement while the app expects another. */
  const instead = (want: ExerciseId, does: ExerciseId, body: Partial<Body>) => play(want, 'L', GOOD, (f, sec) => ({ ...simulateExercise(does, 'L', sec, { ...GOOD, ...body }, 1280, 720, 2), t: f.t }))
  /** A squat that stops partway down. */
  const part = (want: ExerciseId, u: number) => play(want, 'L', GOOD, (f, sec) => { const a = simulateExercise('squat', 'L', -1, GOOD), b = simulateExercise('squat', 'L', sec, GOOD, 1280, 720, 2); return { ...b, t: f.t, pts: b.pts.map((p, i) => ({ ...p, x: a.pts[i].x + (p.x - a.pts[i].x) * u, y: a.pts[i].y + (p.y - a.pts[i].y) * u })) } })
  it.each(['hinge', 'rdl'] as const)('%s: squats never count, whatever the trunk does', id => {
    for (const trunk of [25, 36, 50]) { const { sum, said } = instead(id, 'squat', { trunk }); expect(sum.done).toBe(0); if (trunk > 25) { expect(sum.missed).toBeGreaterThan(3); expect(said.some(x => x.includes('That’s a squat'))).toBe(true); expect(said).not.toContain('1') } }
  })
  it.each(['hinge', 'rdl'] as const)('%s: a half squat does not count either', id => expect(part(id, 0.6).sum.done).toBe(0))
  it.each([[12, 60], [30, 55], [40, 70], [22, 45]])('a real hinge still counts with %i° of knee bend and %i° of lean', (rdlKnee, rdl) => {
    for (const id of ['hinge', 'rdl'] as const) { const { sum } = instead(id, 'rdl', { rdlKnee, rdl }); expect(sum.missed).toBe(0); expect(sum.done).toBe(sum.target); expect(sum.tips).toEqual([]) }
  })
  it.each(['squat', 'gobletSquat'] as const)('%s: a hinge does not count as a squat', id => expect(instead(id, 'rdl', { rdlKnee: 20, rdl: 64 }).sum.done).toBe(0))
  it('counts only the hinges in a mixed set', () => {
    const { sum } = play('hinge', 'L', GOOD, (f, sec) => ({ ...simulateExercise(sec > 0 && Math.floor(sec / 3.4) % 2 ? 'squat' : 'rdl', 'L', sec, GOOD, 1280, 720, 2), t: f.t }))
    expect(sum.done).toBeGreaterThan(8); expect(sum.missed).toBeGreaterThan(7)
  })
})

describe('workout sets', () => {
  it.each([['pushup', { pushElbow: 125 }, 'shallow'], ['press', { pressTop: 120 }, 'short'], ['curl', { curlTop: 85 }, 'short'], ['plank', { sag: 24 }, 'sag'], ['plank', { sag: -36 }, 'pike']] as [ExerciseId, Partial<Body>, string][])('%s %o', (id, bad, fault) => {
    const { sum } = play(id, 'L', { ...GOOD, ...bad }); expect(sum.tips.map(t => t.id)).toEqual([fault]); expect(sum.done).toBeLessThanOrEqual(sum.mode === 'hold' ? 2 : 1)
  })
  it('does not count lying flat as a plank', () => {
    const flat = (f: Frame) => ({ ...f, pts: f.pts.map((p, i) => ({ ...p, y: f.pts[LM.ankleL].y + (p.y - f.pts[LM.ankleL].y) * (i > 0 ? 0.25 : 1) })) })
    expect(play('plank', 'L', GOOD, (f, sec) => (sec > 5 ? flat(f) : f), 40000).sum.done).toBeLessThanOrEqual(6)
  })
  it('a tracking glitch in the middle does not split one repetition into two', () => {
    let i = 0
    const { sum } = play('curl', 'L', GOOD, (f, sec) => (sec > 0 && sec % 3.4 > 1.4 && sec % 3.4 < 1.48 ? { ...simulateExercise('curl', 'L', -1, GOOD), t: f.t } : (i++, f)), 45000)
    expect(sum.done).toBe(10); expect(sum.tips).toEqual([]); expect(i).toBeGreaterThan(900)
  })
  it('uses the chosen target', () => {
    const c = makeCoach('squat', 'L', 12); expect(c.summary().target).toBe(12)
    expect(makeCoach('plank', 'L', 45).summary().target).toBe(45); expect(makeCoach('squat', 'L').summary().target).toBe(8)
  })
  it('ends by itself when someone stops early', () => {
    const { sum, status } = play('squat', 'L', GOOD, (f, sec) => (sec > 3.4 * 5 ? { ...simulateExercise('squat', 'L', -1, GOOD, 1280, 720, 2), t: f.t } : f), 60000)
    expect(status.phase).toBe('done'); expect(sum.done).toBe(5)
  })
  it('ends when someone stands up out of a push-up', () => {
    const { sum, status } = play('pushup', 'L', GOOD, (f, sec) => (sec > 3.4 * 4 ? { ...simulateExercise('squat', 'L', -1, GOOD, 1280, 720, 2), t: f.t } : f), 60000)
    expect(status.phase).toBe('done'); expect(sum.done).toBe(4)
  })
  it('does not count someone standing about as a push-up', () => {
    const { sum } = play('pushup', 'L', GOOD, f => ({ ...simulateExercise('squat', 'L', -1, GOOD, 1280, 720, 2), t: f.t }), 30000)
    expect(sum.done).toBe(0)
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

/** Pairs that really are the same movement to the camera. */
const SAME: Partial<Record<ExerciseId, ExerciseId[]>> = { squat: ['gobletSquat'], gobletSquat: ['squat'], miniSquat: ['stepDown'], stepDown: ['miniSquat'], hinge: ['rdl'], rdl: ['hinge'], /* the standing moments between squats are a balance */ singleLeg: ['miniSquat', 'stepDown'] }
describe('strict: a different movement never counts', () => {
  it.each(ALL)('%s', want => {
    const counted = ALL.filter(does => does !== want && !SAME[want]?.includes(does)).filter(does => {
      const { sum } = play(want, 'L', GOOD, (f, sec) => (sec > 0 ? { ...simulateExercise(does, 'L', sec, GOOD, 1280, 720, 2), t: f.t } : f), 40000)
      return sum.done > (sum.mode === 'hold' ? 1 : 0)
    })
    expect(counted).toEqual([])
  }, 30000)
})
describe('strict but not fussy', () => {
  it('says what is wanted when it sees a different movement', () => {
    const { said } = play('squat', 'L', GOOD, (f, sec) => (sec > 0 ? { ...simulateExercise('rdl', 'L', sec, GOOD, 1280, 720, 2), t: f.t } : f), 30000)
    expect(said.some(x => x.startsWith('I haven’t seen a repetition yet'))).toBe(true)
  })
  it('a step-down on two legs does not count, and a caving knee gets the right reason', () => {
    const level = (f: Frame) => ({ ...f, pts: f.pts.map((p, i) => (i === LM.ankleR ? { ...p, y: f.pts[LM.ankleL].y } : p)) })
    const two = play('stepDown', 'L', GOOD, level).sum; expect(two.done).toBe(0); expect(two.tips[0].id).toBe('legs')
    expect(play('stepDown', 'L', { ...GOOD, slKnee: 12 }).sum.tips.map(t => t.id)).toEqual(['knee'])
  })
  it.each([['squat', { trunk: 48 }], ['curl', { curlSwing: 5 }], ['curl', { curlDrift: 9 }], ['press', { pressLag: 8 }], ['pushup', { sag: 8 }], ['plank', { sag: 8 }], ['splitSquat', { lungeLean: 18 }], ['miniSquat', { slSway: 8 }], ['wallAngel', { armL: 150 }]] as [ExerciseId, Partial<Body>][])('%s %o still counts', (id, body) => {
    const { sum } = play(id, 'L', { ...GOOD, ...body }); expect(sum.done).toBe(sum.target); expect(sum.missed).toBe(0)
  })
  it('a quick repetition counts, with a reminder', () => {
    const { sum } = play('squat', 'L', GOOD, (f, sec) => (sec > 0 ? { ...simulateExercise('squat', 'L', sec * 2.4, GOOD, 1280, 720, 2), t: f.t } : f))
    expect(sum.done).toBe(8); expect(sum.tips.map(t => t.id)).toEqual(['fast'])
  })
  it('the plank clock stops while the hips sag', () => {
    const { sum } = play('plank', 'L', GOOD, (f, sec) => (sec > 5 && sec < 15 ? { ...simulateExercise('plank', 'L', sec, { ...GOOD, sag: 24 }, 1280, 720, 2), t: f.t } : f))
    expect(sum.done).toBe(30); expect(sum.missed).toBeGreaterThanOrEqual(8)
  })
})
