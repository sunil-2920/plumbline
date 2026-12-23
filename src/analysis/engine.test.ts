import { describe, expect, it } from 'vitest'
import { HEALTHY, simulate, STIFF, type Body } from '../sim/body'
import { FrameSmoother } from '../pose/oneEuro'
import { LM, type Frame } from '../pose/types'
import { CHECKS, checkById, type CheckId } from './checks'
import { EXERCISES } from './exercises'
import { buildReport } from './findings'
import { CheckRunner, framingProblem, type Status } from './runner'

/** Plays a simulated person through a whole check, as the camera screen does. */
function play(id: CheckId, body: Body, o: { noise?: number; fps?: number; change?: (f: Frame, t: number) => Frame | null; max?: number } = {}) {
  const run = new CheckRunner(checkById(id), 500), sm = new FrameSmoother()
  let go = -1, s: Status | undefined
  const log: Status[] = []
  for (let t = 1; t < (o.max ?? 90000); t += 1000 / (o.fps ?? 30)) {
    const raw = { ...simulate(id, go < 0 ? -1 - t / 1e6 : (t - go) / 1000, body, 1280, 720, o.noise ?? 2), t }
    const f = o.change ? o.change(raw, t) : raw
    s = run.update(t, f && sm.next(run.prepare(f))); log.push(s)
    if (s.phase === 'record' && go < 0) go = t + 400
    if (s.phase === 'done') break
  }
  return { result: run.result(), status: s!, log }
}
const all = (b: Body) => CHECKS.map(c => play(c.id, b).result)

describe('measurements match the simulated body', () => {
  it.each([['healthy', HEALTHY], ['stiff', STIFF]] as const)('%s squat, side', (_, b) => {
    const m = play('squatSide', b).result.measures
    expect(m.trunk.n).toBe(5)
    expect(Math.abs(m.trunk.value - b.trunk)).toBeLessThan(3)
    expect(Math.abs(m.shin.value - b.shin)).toBeLessThan(3)
    expect(Math.abs(m.depth.value - (b.shin + 88))).toBeLessThan(4)
    expect(Math.abs(m.heelLift.value - b.heel)).toBeLessThan(4)
  })
  it('finds which knee moves in, and which way the hips shift', () => {
    const m = play('squatFront', { ...HEALTHY, kneeInR: 14, shift: 9 }).result.measures
    expect(Math.abs(m.kneeInR.value - 14)).toBeLessThan(2.5)
    expect(m.kneeInL.value).toBeLessThan(3)
    expect(Math.abs(m.shift.value - 9)).toBeLessThan(2)
  })
  it.each(['ankleL', 'ankleR'] as const)('%s bend', id => {
    expect(Math.abs(play(id, STIFF).result.measures.shin.value - STIFF.ankleMax)).toBeLessThan(3)
  })
  it('overhead reach and arching', () => {
    const m = play('overhead', STIFF).result.measures
    expect(Math.abs(m.arm.value - STIFF.arm)).toBeLessThan(4)
    expect(Math.abs(m.arch.value - STIFF.arch)).toBeLessThan(3)
  })
  it('posture, including which side is higher', () => {
    const m = play('postureFront', { ...HEALTHY, shoulderTilt: -5 }).result.measures
    expect(Math.abs(m.shoulderTilt.value + 5)).toBeLessThan(1)
    expect(Math.abs(play('postureSide', STIFF).result.measures.headForward.value - STIFF.head)).toBeLessThan(3)
  })
  it.each(['balanceL', 'balanceR'] as const)('%s hold time', id => {
    expect(Math.abs(play(id, STIFF).result.measures.hold.value - 7)).toBeLessThan(0.6)
    expect(play(id, HEALTHY).result.measures.hold.value).toBeCloseTo(20, 0)
  })
  it.each([['healthy', HEALTHY], ['stiff', STIFF]] as const)('%s shoulder, hamstring, hip, spine and neck ranges', (_, b) => {
    const near = (id: CheckId, k: string, want: number, tol = 3) => { const r = play(id, b).result; expect(r.quality, id).toBe('good'); expect(Math.abs(r.measures[k].value - want), `${id}.${k} ${r.measures[k].value} vs ${want}`).toBeLessThan(tol) }
    for (const s of ['L', 'R'] as const) {
      near(`shoulderRot${s}`, 'er', b.er, 4); near(`shoulderRot${s}`, 'ir', b.ir, 4)
      near(`hipRot${s}`, 'ir', b.hipIr); near(`hipRot${s}`, 'er', b.hipEr)
      near(`ham${s}`, 'ext', b.ham); near(`hipExt${s}`, 'ext', b.hipExt)
    }
    near('sideBend', 'left', b.bendL); near('sideBend', 'right', b.bendR)
    near('neck', 'left', b.neckL, 4); near('neck', 'right', b.neckR, 4); near('fold', 'fold', b.fold, 4)
  })
  it.each([['healthy', HEALTHY], ['stiff', STIFF]] as const)('%s walk, lunge, single-leg squat and shoulder reaches', (_, b) => {
    const near = (id: CheckId, k: string, want: number, tol = 3) => { const r = play(id, b).result; expect(r.quality, id).toBe('good'); expect(Math.abs((r.measures[k]?.value ?? NaN) - want), `${id}.${k} ${r.measures[k]?.value} vs ${want}`).toBeLessThan(tol) }
    for (const s of ['L', 'R'] as const) {
      near(`lunge${s}`, 'depth', b.lunge, 4); near(`lunge${s}`, 'trunk', b.lungeLean)
      near(`slSquat${s}`, 'kneeIn', b.slKnee, 2.5); near(`slSquat${s}`, 'sway', b.slSway)
    }
    near('armsOut', 'left', b.armL, 4); near('armsOut', 'right', b.armR, 4)
    near('handBack', 'left', b.backL, 4); near('handBack', 'right', b.backR, 4)
    near('walk', 'step', b.step * (1 - b.stepDiff / 200), 6); near('walk', 'uneven', b.stepDiff, 6)
    near('walk', 'cadence', b.cadence, 6); near('walk', 'lean', b.walkLean)
  })
  it('finds uneven steps even when the tracker mixes up the legs now and then', () => {
    let i = 0
    const mix = (f: Frame) => { if (i++ % 5 < 3) return f; const pts = [...f.pts]; for (const j of [25, 27, 29, 31]) [pts[j], pts[j + 1]] = [pts[j + 1], pts[j]]; return { ...f, pts } }
    const m = play('walk', { ...HEALTHY, stepDiff: 20 }, { change: mix }).result.measures
    expect(Math.abs(m.uneven.value - 20)).toBeLessThan(7)
  })
  it('standing still is not walking', () => {
    const r = play('walk', HEALTHY, { change: (_, t) => ({ ...simulate('postureSide', -1 - t / 1e6, HEALTHY, 1280, 720, 3), t }) }).result
    expect(r.quality).toBe('poor'); expect(buildReport([r]).fine).toEqual([])
  })
  it('a hand that never goes behind the back is reported as unseen, not as stiff', () => {
    const r = play('handBack', { ...HEALTHY }, { change: (f, t) => (t > 11000 ? { ...simulate('handBack', -1 - t / 1e6, HEALTHY, 1280, 720, 2), t } : f) }).result
    const rep = buildReport([r])
    expect(r.measures.left.value).toBeGreaterThan(50); expect(r.measures.right).toBeUndefined()
    expect(rep.findings).toEqual([]); expect(rep.unsure.map(u => u.id)).toEqual(['handBack'])
  })
  it('keeps hands apart from behind while the tracker flips left and right', () => {
    let i = 0
    const flip = (f: Frame) => { if (i++ % 5 < 3) return f; const pts = [...f.pts]; for (let j = 11; j < 33; j += 2) [pts[j], pts[j + 1]] = [pts[j + 1], pts[j]]; return { ...f, pts } }
    const r = play('handBack', STIFF, { change: flip }).result
    expect(Math.abs(r.measures.left.value - STIFF.backL)).toBeLessThan(4); expect(Math.abs(r.measures.right.value - STIFF.backR)).toBeLessThan(4)
  })
  it('does not count squats done on both feet as single-leg squats', () => {
    const down = (f: Frame) => ({ ...f, pts: f.pts.map((p, i) => i === LM.ankleR ? { ...p, y: f.pts[LM.ankleL].y } : p) })
    expect(play('slSquatL', STIFF, { change: down }).result.quality).toBe('poor')
  })
  it('counts single-leg squats when standing height shifts after lifting the foot', () => {
    const r = play('slSquatL', STIFF, { change: (f, t) => (t > 5600 ? { ...f, pts: f.pts.map((p, i) => i === LM.hipL || i === LM.hipR ? { ...p, y: p.y + 14 } : p) } : f) }).result
    expect(r.measures.kneeIn.n).toBe(3)
  })
  it('will not measure shoulder rotation with the arm hanging down', () => {
    const r = play('shoulderRotL', HEALTHY, { change: (_, t) => ({ ...simulate('postureSide', -1 - t / 1e6, HEALTHY, 1280, 720, 2), t }) }).result
    expect(r.quality).toBe('poor'); expect(buildReport([r]).findings).toEqual([])
    expect(r.note).toMatch(/starting position/)
  })
  it('seated checks wait until the person sits', () => {
    expect(framingProblem(simulate('squatSide', -1), checkById('hamL'))).toMatch(/Sit down/)
    expect(framingProblem(simulate('squatFront', -1), checkById('hipRotL'))).toMatch(/Sit down/)
  })
  it('still works at 10 frames a second', () => {
    const m = play('squatSide', STIFF, { fps: 10 }).result.measures
    expect(m.trunk.n).toBe(5)
    expect(Math.abs(m.trunk.value - STIFF.trunk)).toBeLessThan(5)
  })
})

it('a drifting heel point alone is not a heel lift', () => {
  // Seen with the real tracker: the heel point climbs toward the ankle in a deep squat while the foot stays flat.
  const drift = (f: Frame) => ({ ...f, pts: f.pts.map((p, i) => i === LM.heelL || i === LM.heelR ? { ...p, y: p.y - Math.max(0, f.pts[LM.hipL].y - 390) * 0.25 } : p) })
  const r = play('squatSide', HEALTHY, { change: drift }).result
  expect(r.measures.heelLift.value).toBeLessThan(5)
  expect(buildReport([r]).findings.map(f => f.id)).not.toContain('heel')
})

it('measures the front leg even when the tracker swaps the legs', () => {
  const swap = (id: string) => (f: Frame) => { const pts = [...f.pts]; for (const i of [25, 27, 29, 31]) [pts[i], pts[i + 1]] = [{ ...pts[i + 1], v: id === 'ankleL' ? 0.02 : 0.9 }, { ...pts[i], v: id === 'ankleL' ? 0.9 : 0.02 }]; return { ...f, pts } }
  for (const id of ['ankleL', 'ankleR'] as const) expect(Math.abs(play(id, STIFF, { change: swap(id) }).result.measures.shin.value - STIFF.ankleMax)).toBeLessThan(3)
})
it('asks for a step forward before the ankle check', () => expect(framingProblem(simulate('squatSide', -1), checkById('ankleL'))).toMatch(/further forward/))

describe('setup refuses bad pictures', () => {
  const f = simulate('squatFront', -1)
  it('explains what is wrong', () => {
    expect(framingProblem(null, checkById('squatFront'))).toMatch(/Step into view/)
    expect(framingProblem(f, checkById('squatFront'))).toBeNull()
    expect(framingProblem(f, checkById('squatSide'))).toMatch(/side-on/)
    expect(framingProblem(simulate('squatSide', -1), checkById('squatFront'))).toMatch(/face the camera/)
    expect(framingProblem(simulate('ankleL', -1), checkById('ankleR'))).toMatch(/Turn around: right/)
    expect(framingProblem({ ...f, pts: f.pts.map((p, i) => i === LM.ankleL ? { ...p, y: f.h + 9 } : p) }, checkById('squatFront'))).toMatch(/feet/)
  })
  it('never starts recording with nobody there', () => expect(play('squatFront', HEALTHY, { change: () => null, max: 20000 }).status.phase).toBe('setup'))
})

describe('messy situations', () => {
  it('starts even when single frames keep dropping out', () => {
    let i = 0
    expect(play('walk', HEALTHY, { change: f => (i++ % 6 === 0 ? null : f) }).result.quality).not.toBe('poor')
  })
  it('survives short dropouts', () => {
    const r = play('squatSide', STIFF, { change: (f, t) => (t % 2000 < 150 ? null : f) }).result
    expect(r.measures.trunk.n).toBe(5)
    expect(r.quality).not.toBe('poor')
  })
  it('ends and reports no result when the person walks off', () => {
    const r = play('squatSide', HEALTHY, { change: (f, t) => (t > 5500 ? null : f) })
    expect(r.status.phase).toBe('done')
    expect(r.result.quality).toBe('poor')
  })
  it('does not count standing still as squats, or guess from it', () => {
    const r = play('squatSide', HEALTHY, { change: (_, t) => ({ ...simulate('squatSide', -1 - t / 1e6, HEALTHY, 1280, 720, 3), t }) }).result
    expect(r.quality).toBe('poor')
    expect(buildReport([r]).findings).toEqual([])
    expect(buildReport([r]).fine).toEqual([])
  })
  it('hard-to-see bodies are rated poor', () => {
    const r = play('squatSide', STIFF, { change: (f, t) => ({ ...f, pts: f.pts.map(p => ({ ...p, v: t < 5200 ? 0.9 : 0.4 })) }) }).result
    expect(r.quality).toBe('poor')
  })
})

describe('unsteady tracking is not trusted', () => {
  // Seen with the real tracker: a scrambled body reported with full confidence.
  const flip = (f: Frame): Frame => ({ ...f, pts: f.pts.map((p, i) => i >= 25 ? { ...p, y: 2 * f.pts[LM.hipL].y - p.y } : p) })
  it('rejects upside-down legs instead of measuring them', () => {
    const r = play('squatSide', HEALTHY, { change: (f, t) => (t > 5500 && f.pts[LM.hipL].y > 400 ? flip(f) : f) }).result
    expect(r.quality).toBe('poor')
    const rep = buildReport([r]); expect(rep.fine).toEqual([]); expect(rep.unsure.length).toBe(1)
  })
  it('lowers trust when repeats disagree', () => {
    let n = 0
    const r = play('squatSide', HEALTHY, { change: (f, t) => { n = Math.floor((t - 5400) / 3400); return { ...f, pts: f.pts.map((p, i) => i === 11 && f.pts[LM.hipL].y > 400 ? { ...p, x: p.x + (n % 2 ? 60 : -60) } : p) } } }).result
    expect(r.quality).not.toBe('good')
  })
  it('says so when the heel lifted in the ankle check', () => {
    const lift = (f: Frame) => { const a = Math.max(0, f.pts[LM.kneeL].y - 505); const pts = f.pts.map((p, i) => i === LM.heelL ? { ...p, y: p.y - a * 1.6 } : i === LM.ankleL || i === LM.kneeL ? { ...p, y: p.y - a * 1.2 } : p); return { ...f, pts } }
    const r = buildReport([play('ankleL', { ...HEALTHY, ankleMax: 44 }, { change: lift }).result])
    expect(r.findings.map(f => f.id)).toEqual(['ankleL'])
    for (const f of r.findings) { expect(f.confidence).toBe('Low certainty'); expect(f.means).toMatch(/heel seemed to lift/) }
  })
})

describe('report', () => {
  it('healthy body: nothing flagged', () => {
    const r = buildReport(all(HEALTHY))
    expect(r.findings.map(f => f.id)).toEqual([]); expect(r.unsure).toEqual([]); expect(r.plan).toEqual([]); expect(r.fine.length).toBeGreaterThan(8)
  })
  it('stiff body: flags what was built in and links lean to the ankles', () => {
    const r = buildReport(all(STIFF)), ids = r.findings.map(f => f.id)
    for (const id of ['ankleL', 'ankleR', 'trunk', 'heel', 'knees', 'arm', 'head', 'shoulders', 'balanceL', 'balanceR', 'er-left', 'ir-right', 'hipIr-left', 'hipEr-right', 'hamL', 'hamR', 'hipExt-left', 'bend-right', 'neck-right', 'fold', 'armsOut-left', 'handBack-right', 'lungeDepthL', 'lungeTrunkR', 'slKneeL', 'slSwayR', 'step', 'uneven', 'cadence', 'walkLean']) expect(ids).toContain(id)
    for (const id of ['ankleDiff', 'shift', 'hips', 'bend-left', 'neck-left', 'armsOut-right', 'handBack-left', 'lungeDiff']) expect(ids).not.toContain(id)
    expect(r.findings.find(f => f.id === 'trunk')!.means).toMatch(/stiff ankles are a likely reason/)
    expect(r.findings.find(f => f.id === 'knees')!.title).toMatch(/^Left knee/)
    expect(r.findings.find(f => f.id === 'fold')!.means).toMatch(/hamstrings are a likely reason/)
    expect(r.plan.length).toBe(6); expect(r.plan.map(p => p.id)).toContain('kneeToWall')
    expect(new Set(r.plan.flatMap(p => EXERCISES[p.id].areas)).size).toBeGreaterThanOrEqual(4)
  })
  it('same lean with good ankles gets a different explanation', () => {
    const r = buildReport(all({ ...HEALTHY, trunk: 58 }))
    expect(r.findings.find(f => f.id === 'trunk')!.means).toMatch(/ankles bent well/)
    expect(r.plan.map(p => p.id)).not.toContain('kneeToWall')
  })
  it('suspects the camera when everything slopes equally', () => {
    const r = buildReport([play('postureFront', { ...HEALTHY, shoulderTilt: 5, hipTilt: 5 }).result])
    expect(r.findings.every(f => f.confidence === 'Low certainty' && /camera/.test(f.means))).toBe(true)
    expect(r.plan).toEqual([])
  })
  it('a painful check gives no exercises that load that area', () => {
    const r = buildReport(all(STIFF).map(x => x.id === 'ankleL' ? { ...x, hurt: true } : x))
    expect(r.hurt).toEqual(['ankleL'])
    expect(r.plan.map(p => p.id)).not.toContain('kneeToWall'); expect(r.findings.map(f => f.id)).not.toContain('ankleL')
  })
})
