import { describe, expect, it } from 'vitest'
import { CheckRunner } from '../analysis/runner'
import { FrameSmoother } from '../pose/oneEuro'
import { HEALTHY, STIFF, type Body } from '../sim/body'
import type { CoachId } from '../workout/moves'
import { ATTACKS, CAMS, doing, film } from './attack'
import { COACHED, makeCoach } from './coach'
import { simulateExercise } from './sim'

/** Going only part of the way is what the easier version is for. */
const RANGE = /half|shallow|quarter|barely|not far|small/i
function run(id: CoachId, frame: (sec: number, t: number) => ReturnType<typeof film>, gentle: boolean, max: number) {
  const c = makeCoach(id, 'L', undefined, false, gentle), r = new CheckRunner(c.check, 300), sm = new FrameSmoother(), said: string[] = []
  for (let t = 1, go = 0; t < max; t += 40) {
    const s = r.update(t, sm.next(r.prepare(frame(go ? (t - go) / 1000 : -1, t))))
    if (s.phase === 'record' && !go) go = t + 400
    if (s.say) said.push(s.say)
    if (s.phase === 'done') break
  }
  return { sum: c.summary(), said }
}
describe('the easier version still refuses bad form', () => {
  it.each(ATTACKS.filter(a => !RANGE.test(a.name)).map(a => [a.id, a.name, a] as const))('%s, %s', (id, name, a) => {
    const start = a.early ? a.does(0) : doing(id, a.side ?? 'L')(-1)
    if (a.side === 'R') return
    const { sum } = run(id, (sec, t) => film(sec > 0 ? a.does(sec) : start, id, 'L', CAMS[1], t), true, 28000)
    expect(sum.done, name).toBeLessThanOrEqual(a.allow ?? 0)
  })
})
const body = (id: CoachId, b: Body, gentle: boolean, max = 90000) => run(id, (sec, t) => ({ ...simulateExercise(id, 'L', sec > 0 ? sec : -1, b, 1280, 720, 2, gentle), t }), gentle, max)
describe('a gentler start', () => {
  it.each(Object.keys(COACHED) as CoachId[])('%s: good form counts in the easier version', id => { const { sum } = body(id, HEALTHY, true); expect(sum).toMatchObject({ done: sum.target, missed: 0 }) })
  it('stops after five that fail, and has said how to make it easier', () => { const { sum, said } = body('stepDown', STIFF, false); expect(sum).toMatchObject({ done: 0, missed: 5 }); expect(said.join(' ')).toContain('If that’s hard: Use a lower step') })
  it('is not praised for only just staying inside a limit', () => expect(body('stepDown', { ...STIFF, slSway: 12 } as Body, false).sum.well ?? '').not.toContain('upright'))
})
