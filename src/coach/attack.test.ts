import { describe, expect, it } from 'vitest'
import { CheckRunner } from '../analysis/runner'
import { FrameSmoother } from '../pose/oneEuro'
import type { Side } from '../pose/types'
import type { V } from '../sim/body'
import type { CoachId } from '../workout/moves'
import { ATTACKS, CAMS, cycle, doing, film, mix, posed, standing, UPRIGHT, type Cam } from './attack'
import { COACHED, makeCoach } from './coach'

function run(id: CoachId, side: Side, cam: Cam, does: (sec: number) => V[], early: boolean, max: number) {
  const c = makeCoach(id, side), r = new CheckRunner(c.check, 300), sm = new FrameSmoother(), said: string[] = [], start = early ? does(0) : doing(id, side)(-1)
  let go = 0
  for (let t = 1; t < max; t += 40) {
    const sec = go ? (t - go) / 1000 : -1, s = r.update(t, sm.next(r.prepare(film(sec > 0 ? does(sec) : start, id, side, cam, t))))
    if (s.phase === 'record' && !go) go = t + 400
    if (s.say) said.push(s.say)
    if (s.phase === 'done') break
  }
  return { sum: c.summary(), said }
}
/** The camera cannot tell which leg is in front, and the app says so. */
const KNOWN = (id: CoachId, name: string) => id === 'splitSquat' && name === 'the other leg in front'

describe('strict: doing it wrong never counts, wherever the camera is', () => {
  it.each(ATTACKS.map(a => [a.id, a.name, a] as const))('%s, %s', (id, name, a) => {
    for (const cam of CAMS) {
      const { sum, said } = run(id, a.side ?? 'L', cam, a.does, !!a.early, 28000)
      expect(sum.done, cam.name).toBeLessThanOrEqual(a.allow ?? 0)
      if (!a.quiet && !KNOWN(id, name)) expect(said.some(x => !/^\d+(\. Good)?$|Halfway/.test(x)), `${cam.name}: says something`).toBe(true)
    }
  })
  it('says that a person lying down is on the floor', () => {
    const a = ATTACKS.find(x => x.id === 'plank' && x.name.includes('FLAT'))!
    expect(run('plank', 'L', CAMS[1], a.does, false, 15000).said.some(x => x.includes('on the floor'))).toBe(true)
  })
})

const kp = (sh: number, hip: number, el = 0) => posed({ ear: [0.79, sh + 0.08], shoulder: [0.62, sh], elbow: [0.62 + el, 0.03], wrist: [0.87 + el, 0.03], hip: [0.15, hip], knee: [-0.25, 0.06], ankle: [-0.66, 0.1], toe: [-0.7, 0.02], heel: [-0.72, 0.15] })
const kpush = (e: number) => posed({ ear: [0.79, 0.6 - 0.27 * e], shoulder: [0.62, 0.53 - 0.27 * e], elbow: [0.62 - 0.22 * e, 0.29], wrist: [0.62, 0.03], hip: [0.17, 0.32 - 0.13 * e], knee: [-0.2, 0.06], ankle: [-0.6, 0.12], toe: [-0.66, 0.05], heel: [-0.66, 0.16] })
const good: [CoachId, string, (s: number) => V[]][] = [
  ['plank', 'on knees', () => kp(0.31, 0.2)], ['plank', 'elbows 15° ahead', () => { const w = doing('plank')(3); return w.map((p, i) => (i === 13 || i === 14 || (i > 14 && i < 23) ? [p[0], p[1], p[2] + 0.08] : p)) }], ['plank', 'slight sag', doing('plank', 'L', { sag: 9 })], ['plank', 'slightly high', doing('plank', 'L', { sag: -15 })],
  ['pushup', 'on knees', s => kpush(cycle(s))], ['pushup', 'elbow 100', doing('pushup', 'L', { pushElbow: 100 })], ['pushup', 'deep', doing('pushup', 'L', { pushElbow: 65 })],
  ['squat', 'very deep', s => mix(UPRIGHT, standing([-0.2, 0.32], 35), cycle(s))], ['squat', 'parallel', s => mix(UPRIGHT, standing([-0.3, 0.46], 42), cycle(s))], ['gobletSquat', 'to a chair', s => mix(UPRIGHT, standing([-0.35, 0.55], 40), cycle(s))], ['gobletSquat', 'high chair', s => mix(UPRIGHT, standing([-0.33, 0.62], 38), cycle(s))],
  ['wallAngel', 'arms 145', doing('wallAngel', 'L', { armL: 145, armR: 147 })], ['curl', 'small sway', doing('curl', 'L', { curlSwing: 6 })], ['neckStretch', '25°', doing('neckStretch', 'L', { neckL: 25 })], ['sideStretch', '18°', doing('sideStretch', 'L', { bendL: 18 })],
]

describe('strict but fair: normal differences still count, wherever the camera is', () => {
  it.each([...(Object.keys(COACHED) as CoachId[]).map(id => [id, 'as shown', doing(id)] as [CoachId, string, (s: number) => V[]]), ...good])('%s, %s', (id, _n, does) => {
    for (const cam of CAMS) { const { sum } = run(id, 'L', cam, does, id === 'pushup' || id === 'plank', 90000); expect(sum, cam.name).toMatchObject({ done: sum.target, missed: 0 }) }
  })
})
