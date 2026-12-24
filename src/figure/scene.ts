import type { PoseId } from '../analysis/checks'
import { simulateExercise } from '../coach/sim'
import { isFloor, isFrontView, LM, type Side } from '../pose/types'
import { HEALTHY, simulate, type Body } from '../sim/body'
import type { CoachId } from '../workout/moves'
import { demoScene, isDemo, PALM, reach, TIP } from './demos'
import { add, cross, mul, norm, sub, type Muscle, type V } from './shape'

export interface Box { at: V; size: V; soft?: boolean }
/** A band or towel pulled straight between two points. */
export interface Strap { a: V; b: V; wide: number; color: V }
export interface Scene {
  /** Seconds in one loop, or 0 to stand still. */
  loop: number
  /** A moment that shows the movement well when nothing may move. */
  still: number
  /** Start and end of the main effort, for the dotted path. */
  effort: [number, number]
  /** Degrees around the person: 0 is face on, 90 is from their left. */
  yaw: number
  world: (sec: number) => V[]
  muscles: [Muscle, 'L' | 'R' | 'both'][]
  /** What the lit muscles show, in words. */
  names: string
  path: ((w: V[]) => V)[]
  weights: boolean
  props: (w: V[]) => Box[]
  straps?: (w: V[]) => Strap[]
  /** Camera height, as an angle. */
  pitch?: number
  /** Frames only the upper body. */
  upper?: boolean
  /** Something to feel stretch, rather than work. */
  stretch?: boolean
}
const J = (n: keyof typeof LM) => (w: V[]) => w[LM[n]]
const hips = (w: V[]): V => mul(add(w[LM.hipL], w[LM.hipR]), 0.5)
const both = (...m: Muscle[]): Scene['muscles'] => m.map(x => [x, 'both'])

/** The usual mistake in each exercise, as body settings for the simulated person. */
export const MISTAKE: Partial<Record<CoachId, { body: Partial<Body>; text: string; /** Where it goes wrong, shown in red. */ hot: Scene['muscles'] }>> = {
  squat: { body: { trunk: 66 }, hot: both('back'), text: 'Chest dropping, leaning too far forward' },
  gobletSquat: { body: { trunk: 66 }, hot: both('back'), text: 'Chest dropping, leaning too far forward' },
  splitSquat: { body: { lungeLean: 38 }, hot: both('back'), text: 'Tipping forward over the front leg' },
  pushup: { body: { sag: 44 }, hot: both('abs', 'hipFront', 'sides'), text: 'Hips sagging toward the floor' },
  plank: { body: { sag: 44 }, hot: both('abs', 'hipFront', 'sides'), text: 'Hips sagging toward the floor' },
  rdl: { body: { barOut: 0.25 }, hot: both('back', 'delts'), text: 'Weight drifting away from the legs' },
  press: { body: { pressLag: 60 }, hot: [['delts', 'R'], ['triceps', 'R'], ['biceps', 'R']], text: 'One arm lagging behind' },
  curl: { body: { curlSwing: 18, curlDrift: 30 }, hot: both('back', 'sides', 'delts'), text: 'Swinging, with elbows drifting forward' },
  miniSquat: { body: { slKnee: 14, slSway: 14 }, hot: both('sides'), text: 'Knee falling inward, body leaning over' },
  stepDown: { body: { slKnee: 14, slSway: 14 }, hot: both('sides'), text: 'Knee falling inward, body leaning over' },
  wallAngel: { body: { armL: 115 }, hot: [['delts', 'L'], ['biceps', 'L'], ['triceps', 'L']], text: 'One arm staying lower' },
}

const WORK: Partial<Record<CoachId, [Muscle[], string]>> = {
  squat: [['quads', 'glutes'], 'thighs and buttocks'], gobletSquat: [['quads', 'glutes'], 'thighs and buttocks'],
  pushup: [['chest', 'triceps', 'delts'], 'chest, shoulders and back of the arms'], plank: [['abs', 'glutes'], 'stomach and buttocks'],
  rdl: [['hams', 'glutes'], 'back of the thighs and buttocks'], hinge: [['hams', 'glutes'], 'back of the thighs and buttocks'],
  press: [['delts', 'triceps'], 'shoulders and back of the arms'], curl: [['biceps'], 'front of the upper arms'],
  splitSquat: [['quads', 'glutes'], 'front leg: thigh and buttock'], miniSquat: [['quads', 'glutes'], 'standing leg: thigh and buttock'], stepDown: [['quads', 'glutes'], 'standing leg: thigh and buttock'],
  kneeToWall: [['calves'], 'front leg: calf and ankle'], wallAngel: [['back', 'delts'], 'upper back and shoulders'], singleLeg: [['calves', 'glutes'], 'standing leg: calf and buttock'],
  sideStretch: [['sides'], 'side of the trunk'], neckStretch: [['neck'], 'side of the neck'],
}
const oneSided = new Set<CoachId>(['splitSquat', 'miniSquat', 'stepDown', 'kneeToWall', 'singleLeg']), stretched = new Set<CoachId>(['sideStretch', 'neckStretch'])

/** The step-down demonstration stands on a step and reaches the free heel to the floor, which the camera view does not need to show. */
const STEP = 0.17
function onStep(w: V[], s: Side): V[] {
  const o = s === 'L' ? 'R' : 'L', v = w.map(p => [p[0], p[1] + STEP, p[2]] as V), h = v[LM[`hip${o}`]], u = Math.max(0, 0.92 + STEP - h[1])
  const an: V = [h[0] + (o === 'L' ? 0.03 : -0.03), Math.max(0.085, h[1] - 0.825), 0.12 + u * 0.3]
  v[LM[`ankle${o}`]] = an; v[LM[`knee${o}`]] = [(h[0] + an[0]) / 2, (h[1] + an[1]) / 2 + 0.005, (h[2] + an[2]) / 2 + 0.045]
  v[LM[`toe${o}`]] = [an[0], an[1] + 0.02, an[2] + 0.15]; v[LM[`heel${o}`]] = [an[0], an[1] - 0.06, an[2] - 0.05]
  return v
}

export function sceneFor(id: PoseId, exercise?: CoachId, side: Side = 'L', wrong = false): Scene {
  if (isDemo(exercise)) return demoScene(exercise)
  const body = { ...HEALTHY, ...(wrong && exercise ? MISTAKE[exercise]?.body : {}) }, own: Side = exercise ? side : id.endsWith('R') ? 'R' : 'L', sign = own === 'L' ? 1 : -1
  const hinge = exercise === 'hinge', rep = hinge || /^(squat|pushup|press|curl|rdl)/.test(id) || id.startsWith('lunge'), single = id.startsWith('slSquat')
  const there = !!exercise && !hinge && /^(ankle|armsOut|fold)/.test(id)
  const loop = id.startsWith('posture') ? 0 : rep ? 3.4 : single ? 8.3 : there ? 6 : id === 'walk' ? 60 * 2 / HEALTHY.cadence * 6 : /^(plank|balance|ham|hipExt|fold|overhead|ankle|armsOut)/.test(id) ? 5 : exercise ? 6 : 12
  const at = (sec: number): V[] => {
    // The camera only needs the trunk to tip. The demonstration also shows the hips travelling back.
    const w = (hinge ? simulate('rdl', sec, body, 480, 480) : exercise ? simulateExercise(exercise, side, sec, body, 480, 480) : simulate(id, sec, body, 480, 480)).world
    if (id === 'press' || id === 'curl' || id === 'rdl' && !hinge) (['L', 'R'] as const).forEach((s, k) => {
      // Handles lie across the body: palms face up in a curl, forward in a press and back in a deadlift.
      const j = k ? -1 : 1, S = w[LM[`shoulder${s}`]], at = w[LM[`wrist${s}`]]
      const arm = (to: V, hint: V) => { const [e, a] = reach(S, to, 0.28, 0.25, hint); w[LM[`elbow${s}`]] = e; w[LM[`wrist${s}`]] = a }
      // The camera never sees these two details: forearms stay upright in a press, and the weights hang in front of the legs in a deadlift.
      if (id === 'press') arm([j * (0.2 + 0.13 * Math.min(1, Math.max(0, 1 - (at[1] - S[1]) / 0.45))), at[1], at[2] + 0.03], [0.5 * j, -1, 0.35])
      if (id === 'rdl') { const h = w[LM[`hip${s}`]], kn = w[LM[`knee${s}`]], u = Math.min(1, Math.max(0, (h[1] - at[1]) / (h[1] - kn[1]))); arm([j * 0.17, at[1], Math.max(at[2], h[2] + (kn[2] - h[2]) * u + 0.13)], [0.6 * j, 0, -1]) }
      const wr = w[LM[`wrist${s}`]], d = norm(sub(wr, w[LM[`elbow${s}`]]))
      w[TIP + k] = add(wr, d); w[PALM + k] = add(wr, mul(norm(cross(d, [1, 0, 0])), id === 'curl' ? 1 : -1))
    })
    // The written steps say back to the wall, elbows bent, so the hands trace that instead of the check's straight arms.
    if (exercise === 'wallAngel') (['L', 'R'] as const).forEach((s, k) => {
      const j = k ? -1 : 1, S = w[LM[`shoulder${s}`]], e = w[LM[`elbow${s}`]], up = Math.atan2(Math.abs(e[0] - S[0]), S[1] - e[1]) / Math.PI, a = (62 + 100 * up) * Math.PI / 180, b = (168 + 8 * up) * Math.PI / 180, z = -0.06
      const E = w[LM[`elbow${s}`]] = [S[0] + j * Math.sin(a) * 0.28, S[1] - Math.cos(a) * 0.28, S[2] + z], W = w[LM[`wrist${s}`]] = [E[0] + j * Math.sin(b) * 0.25, E[1] - Math.cos(b) * 0.25, E[2] - 0.01]
      w[TIP + k] = add(W, norm(sub(W, E))); w[PALM + k] = add(W, [0, 0, 1])
    })
    return exercise === 'stepDown' ? onStep(w, side) : w
  }
  // Movements that end somewhere other than they began ease back instead of jumping.
  const back = loop && !rep && !there && !single && id !== 'walk' && id !== 'plank' ? 0.7 : 0
  const world = (sec: number): V[] => {
    if (!loop) return at(-1)
    const t = sec % loop
    if (single) return at(1 + sec % 6.8 % 3.4 + 0.5) // skip the foot lift, repeat the squat
    if (!back || t < loop - back) return at(Math.max(0.001, t))
    const u = (t - loop + back) / back, e = u * u * (3 - 2 * u), a = at(loop - back), b = at(0.001)
    return a.map((p, i) => add(mul(p, 1 - e), mul(b[i], e)))
  }
  const n = <K extends string>(k: K) => `${k}${own}` as `${K}${Side}`
  const path: Scene['path'] = /^squat|^lunge|^rdl|^fold/.test(id) || single ? [hips] : id === 'pushup' ? [J('shoulderL')] : id === 'press' || id === 'armsOut' ? [J('wristL'), J('wristR')] : id === 'curl' ? [J('wristL')]
    : id.startsWith('ankle') ? [J(n('knee'))] : id.startsWith('ham') || id.startsWith('hipExt') || id.startsWith('hipRot') ? [J(n('ankle'))] : id.startsWith('shoulderRot') ? [J(n('wrist'))] : id === 'overhead' ? [J('wristL')] : id === 'sideBend' || id === 'neck' ? [w => mul(add(w[LM.earL], w[LM.earR]), 0.5)] : []
  const work = exercise && WORK[exercise]
  const opposite: Side = own === 'L' ? 'R' : 'L'
  const checks: [RegExp, Scene['muscles'], string][] = [[/^ham/, [['hams', own]], 'back of the thigh'], [/^ankle/, [['calves', own]], 'calf'], [/^hipExt/, [['hipFront', own]], 'front of the hip'], [/^squat/, both('quads', 'glutes'), 'thighs and buttocks'], [/^fold/, both('hams'), 'back of the thighs'], [/^sideBend/, both('sides'), 'sides of the trunk'], [/^neck/, both('neck'), 'sides of the neck'], [/^shoulderRot/, [['delts', own]], 'shoulder'], [/^(overhead|armsOut|handBack)/, both('delts'), 'shoulders'], [/^(lunge|slSquat)/, [['quads', own], ['glutes', own]], 'thigh and buttock']]
  const check = checks.find(c => c[0].test(id))
  return {
    loop: single ? 6.8 : loop, still: rep || single ? 1.7 : 2.8, effort: single ? [0, 1.53] : rep ? [0.001, 1.53] : [0.001, 2.9], world, path, weights: id === 'press' || id === 'curl' || id === 'rdl',
    yaw: exercise === 'kneeToWall' ? sign * 118 : exercise === 'singleLeg' ? sign * 55 : isFloor(id) ? sign * 66 : isFrontView(id) ? sign * 20 : sign * 58,
    muscles: wrong && exercise && MISTAKE[exercise] ? MISTAKE[exercise]!.hot.map(([m, s]) => [m, s] as Scene['muscles'][number]).concat(single ? [['quads', own]] : []) : work ? work[0].map(m => [m, oneSided.has(exercise!) ? own : stretched.has(exercise!) ? opposite : 'both']) : check?.[1] ?? [],
    names: work?.[1] ?? check?.[2] ?? '',
    props: () => {
      const w = at(rep || single ? 1.9 : 2.95), h = hips(w)
      if (exercise === 'gobletSquat') return [{ at: [0, (h[1] - 0.1) / 2, h[2] - 0.08], size: [0.42, h[1] - 0.1, 0.36] }]
      if (id.startsWith('ham') || id.startsWith('hipRot')) return [{ at: [0, (h[1] - 0.095) / 2, h[2] + 0.02], size: [0.5, h[1] - 0.095, 0.42] }]
      if (exercise === 'stepDown') return [{ at: [sign * 0.14, STEP / 2, 0.03], size: [0.26, STEP, 0.36] }]
      if (exercise === 'kneeToWall') return [{ at: [0, 0.6, w[LM[n('knee')]][2] + 0.075], size: [0.9, 1.2, 0.03], soft: true }]
      if (exercise === 'wallAngel') return [{ at: [0, 0.975, h[2] - 0.145], size: [1.5, 1.95, 0.03], soft: true }]
      return []
    },
  }
}
