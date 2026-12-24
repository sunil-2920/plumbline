import type { ExerciseId } from '../analysis/exercises'
import { LM, type Side } from '../pose/types'
import type { Box, Scene, Strap } from './scene'
import { add, cross, dot, mul, norm, sub, type Muscle, type V } from './shape'

/**
 * Demonstrations for exercises the camera does not coach, posed by hand. Metres, y up, floor at 0. Standing people face +z
 * with their left at +x. Content needs sign-off from a licensed physiotherapist before release.
 */
interface Limb { /** Wrist or ankle. */ to: V; /** Which way the elbow or knee points. */ hint: V }
interface Arm extends Limb { /** Where the fingers point and the palm faces. Without them the hand carries on from the forearm. */ hand?: [V, V] }
interface Leg extends Limb { /** From ankle to toes. */ toe?: V }
interface Pose { hip: V; /** Hips to shoulders. Two directions bend the back half way. */ up: V | [V, V]; /** Toward the person's left, for hips and chest. */ left?: V; chest?: V; /** The ears, measured from between the shoulders, and which way the face points. */ head?: V; face?: V; L: Arm; R: Arm; l: Leg; r: Leg }
interface Demo { pose: (u: number, v: number) => Pose; /** Seconds for: going in, holding, coming back, resting. */ beat: [number, number, number, number]; /** Repeats the same beat for the other side, as `v`. */ swap?: boolean; yaw: number; pitch?: number; /** Shows only the upper body, for small movements. */ upper?: boolean; muscles: Scene['muscles']; names: string; stretch?: boolean; path?: ((w: V[]) => V)[]; props?: Box[]; straps?: (w: V[]) => Strap[] }

const D = Math.PI / 180, X: V = [1, 0, 0], Y: V = [0, 1, 0], Z: V = [0, 0, 1], TOE: V = [0, -0.06, 0.15]
const neg = (a: V) => mul(a, -1), mix = (a: V, b: V, u: number) => add(a, mul(sub(b, a), u)), lerp = (a: number, b: number, u: number) => a + (b - a) * u
/** Up, tipped forward by `deg`. */
const tip = (deg: number): V => [0, Math.cos(deg * D), Math.sin(deg * D)]
/** Two bones of fixed length that reach for a point. Returns the middle joint and where the end really gets to. */
export function reach(a: V, b: V, l1: number, l2: number, hint: V): [V, V] {
  const full = sub(b, a), n = norm(full), d = Math.min(Math.hypot(...full), (l1 + l2) * 0.998), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), side = norm(sub(hint, mul(n, dot(hint, n))))
  return [add(a, add(mul(n, x), mul(side, Math.sqrt(Math.max(0, l1 * l1 - x * x))))), add(a, mul(n, d))]
}
/** Extra points after the tracker's 33: the middle of the back, then finger and palm directions for each hand. */
export const SPINE = 33, TIP = 34, PALM = 36
function build(p: Pose): V[] {
  const [low, high] = (Array.isArray(p.up[0]) ? p.up as [V, V] : [p.up, p.up] as [V, V]).map(norm), left = norm(p.left ?? X), chest = norm(p.chest ?? left)
  const spine = add(p.hip, mul(low, 0.27)), sh = add(spine, mul(high, 0.23)), front = norm(cross(chest, high))
  const ear = add(sh, p.head ?? add(mul(high, 0.17), mul(front, 0.012))), face = norm(p.face ?? front), ex = norm(sub(chest, mul(face, dot(chest, face))))
  const out: V[] = Array.from({ length: 33 }, () => add(ear, mul(face, 0.1)))
  out[SPINE] = spine
  const set = (n: string, s: Side, v: V) => { out[LM[`${n}${s}` as keyof typeof LM]] = v }
  for (const s of ['L', 'R'] as const) {
    const j = s === 'L' ? 1 : -1, arm = p[s], leg = s === 'L' ? p.l : p.r, S = add(sh, mul(chest, 0.18 * j)), H = add(p.hip, mul(left, 0.1 * j))
    const [elbow, wrist] = reach(S, arm.to, 0.28, 0.25, arm.hint), [knee, ankle] = reach(H, leg.to, 0.42, 0.42, leg.hint)
    set('ear', s, add(ear, mul(ex, 0.075 * j))); set('eye', s, add(ear, add(mul(face, 0.08), mul(ex, 0.03 * j)))); set('shoulder', s, S); set('elbow', s, elbow); set('wrist', s, wrist); set('hip', s, H); set('knee', s, knee); set('ankle', s, ankle)
    const toe = leg.toe ?? TOE; set('toe', s, add(ankle, toe)); set('heel', s, add(ankle, mul(toe, -0.3)))
    for (const i of [17, 19, 21]) out[i + (j > 0 ? 0 : 1)] = wrist
    if (arm.hand) { const k = j > 0 ? 0 : 1; out[TIP + k] = add(wrist, arm.hand[0]); out[PALM + k] = add(wrist, arm.hand[1]) }
  }
  return out
}

const J = (n: keyof typeof LM) => (w: V[]) => w[LM[n]]
const mid = (a: keyof typeof LM, b: keyof typeof LM) => (w: V[]) => mul(add(w[LM[a]], w[LM[b]]), 0.5)
const both = (...m: Muscle[]): Scene['muscles'] => m.map(x => [x, 'both'])
/** Hands on hips, wherever the trunk points. */
const onHips = (hip: V, up: V, left: V = X): Pick<Pose, 'L' | 'R'> => {
  const u = norm(up), f = norm(cross(left, u)), at = (j: number): Arm => ({ to: add(hip, add(mul(u, 0.09), add(mul(left, 0.2 * j), mul(f, -0.01)))), hint: add(mul(left, j), mul(f, -0.35)), hand: [add(mul(f, 0.75), mul(left, -0.5 * j)), mul(left, -j)] })
  return { L: at(1), R: at(-1) }
}
const hang = (hip: V, up: V): Pick<Pose, 'L' | 'R'> => { const s = add(hip, mul(norm(up), 0.5)), at = (j: number): Arm => ({ to: add(s, [0.23 * j, -0.51, 0.04]), hint: [0.3 * j, 0, -1] }); return { L: at(1), R: at(-1) } }
const stand = (z = 0): Pick<Pose, 'l' | 'r'> => ({ l: { to: [0.1, 0.08, z], hint: Z }, r: { to: [-0.1, 0.08, z], hint: Z } })
const WALL = (z: number): Box => ({ at: [0, 0.975, z], size: [1.2, 1.95, 0.03], soft: true })
/** A chair whose seat is centred at z. `back` is the height of a backrest on its far side. */
const chair = (z: number, seat: number, back = 0): Box[] => {
  const legs = [-1, 1].flatMap(i => [-1, 1].map((k): Box => ({ at: [i * 0.2, (seat - 0.05) / 2, z + k * 0.19], size: [0.04, seat - 0.05, 0.04] })))
  return [{ at: [0, seat - 0.025, z], size: [0.46, 0.05, 0.44] }, ...legs, ...(back ? [{ at: [0, (seat + back) / 2, z - 0.21], size: [0.44, back - seat, 0.04] } as Box] : [])]
}
const BAND: V = [0.24, 0.56, 0.42], CLOTH: V = [1.3, 1.24, 1.12]
/** Lying on the back, head toward -z. */
const BACK = { up: neg(Z), head: [0, 0, -0.18] as V, face: Y }, onBack = (j: number): Arm => ({ to: [0.33 * j, 0.05, 0.02], hint: [j, 0, 0], hand: [Z, neg(Y)] })
/** Lying on the left side, head toward +x, facing +z. */
const SIDE = { left: neg(Y) }

/** Everything the camera does not coach. */
export type DemoId = Exclude<ExerciseId, 'kneeToWall' | 'gobletSquat' | 'stepDown' | 'hinge' | 'sideStretch' | 'neckStretch' | 'splitSquat' | 'miniSquat' | 'wallAngel' | 'singleLeg'>
export const DEMOS: Record<DemoId, Demo> = {
  calfStretch: { beat: [1.8, 2.6, 1, 0.5], yaw: 68, muscles: [['calves', 'R']], names: 'back calf', stretch: true, path: [mid('hipL', 'hipR')], props: [WALL(0.56)],
    pose: u => {
      const hip: V = [0, lerp(0.86, 0.75, u), lerp(-0.08, -0.03, u)], hand: [V, V] = [Y, Z]
      return { hip, up: tip(lerp(7, 5, u)), L: { to: [0.2, 1.24, 0.5], hint: [0.5, -1, 0], hand }, R: { to: [-0.2, 1.24, 0.5], hint: [-0.5, -1, 0], hand }, l: { to: [0.1, 0.08, 0.2], hint: Z }, r: { to: [-0.1, 0.08, -0.36], hint: Z } }
    } },
  bandWalk: { beat: [0.75, 0.12, 0.75, 0.12], swap: true, yaw: 14, muscles: both('glutes'), names: 'outside of the hips', path: [J('ankleL')],
    pose: () => side(0, 0, 0),
    straps: w => {
      const at = (s: Side) => add(w[LM[`knee${s}`]], mul(norm(sub(w[LM[`hip${s}`]], w[LM[`knee${s}`]])), 0.09)), l = add(at('L'), [0.07, 0, 0]), r = add(at('R'), [-0.07, 0, 0])
      const f = (p: V, z: number): V => [p[0], p[1], p[2] + z], s = (a: V, b: V): Strap => ({ a, b, wide: 0.05, color: BAND })
      return [s(f(l, 0.072), f(r, 0.072)), s(f(l, -0.072), f(r, -0.072)), s(f(l, 0.072), f(l, -0.072)), s(f(r, 0.072), f(r, -0.072))]
    } },
  clamshell: { beat: [1.3, 0.5, 1.4, 0.4], yaw: 16, pitch: 0.36, muscles: [['glutes', 'R']], names: 'side of the top hip', path: [J('kneeR')],
    pose: u => ({ ...SIDE, hip: [-0.05, 0.185, 0], up: [1, 0.05, 0], head: [0.18, -0.035, 0.01], face: Z,
      L: { to: [0.86, 0.05, 0.16], hint: [0.6, 0, 1] }, R: { to: [0.3, 0.06, 0.36], hint: [0.2, 1, 0.3], hand: [[0.5, 0, 0.8], neg(Y)] },
      l: { to: [-0.56, 0.06, 0.03], hint: [0, -0.05, 1], toe: [-0.1, 0, 0.12] }, r: { to: [-0.56, 0.155, 0.03], hint: [0, Math.sin(lerp(-4, 52, u) * D), Math.cos(lerp(-4, 52, u) * D)], toe: [-0.1, 0, 0.12] } }) },
  hipFlexor: { beat: [1.8, 2.6, 1, 0.5], yaw: 66, muscles: [['hipFront', 'L']], names: 'front of the kneeling hip', stretch: true, path: [mid('hipL', 'hipR')], props: [{ at: [0.1, 0.02, -0.1], size: [0.28, 0.04, 0.3] }],
    pose: u => {
      const a = lerp(0, 24, u) * D, hip: V = [0, 0.095 + 0.42 * Math.cos(a), -0.1 + 0.42 * Math.sin(a)]
      return { hip, up: tip(lerp(3, -1, u)), ...onHips(hip, Y), l: { to: [0.1, 0.07, -0.52], hint: [0, -1, 0.4], toe: [0, -0.025, -0.16] }, r: { to: [-0.1, 0.08, 0.42], hint: [0, 0.5, 1] } }
    } },
  deadBug: { beat: [1.7, 0.4, 1.4, 0.3], swap: true, yaw: 74, pitch: 0.24, muscles: both('abs'), names: 'stomach', path: [J('ankleL'), J('wristR')],
    pose: (u, v) => {
      const leg = (j: number, k: number): Leg => ({ to: mix([0.1 * j, 0.55, 0.46], [0.1 * j, 0.17, 0.87], k), hint: [0, 1, -1], toe: [0, 0.14, 0.07] })
      const arm = (j: number, k: number): Arm => ({ to: [0.19 * j, 0.12 + 0.53 * Math.cos(82 * k * D), -0.45 - 0.53 * Math.sin(82 * k * D)], hint: [j, 0, 1] })
      return { ...BACK, hip: [0, 0.12, 0.05], L: arm(1, v), R: arm(-1, u), l: leg(1, u), r: leg(-1, v) }
    } },
  wallSlide: { beat: [1.6, 0.6, 1.5, 0.4], yaw: 118, muscles: both('back', 'delts'), names: 'around the shoulder blades', path: [J('wristL')], props: [WALL(0.44)],
    pose: u => {
      const arm = (j: number): Arm => ({ to: [0.2 * j, lerp(1.5, 1.82, u), 0.385], hint: [0.15 * j, -1, 0.7 + u], hand: [Y, [-j * 0.9, 0, 0.4]] })
      return { hip: [0, 0.915, lerp(0, 0.03, u)], up: tip(lerp(3, 11, u)), face: norm([0, 0.12 * u, 1]), L: arm(1), R: arm(-1), ...stand(-0.03) }
    } },
  latStretch: { beat: [1.9, 2.6, 1.1, 0.4], yaw: 78, muscles: both('sides', 'back'), names: 'sides of the back', stretch: true, path: [mid('shoulderL', 'shoulderR')], props: chair(0.7, 0.42),
    pose: u => {
      const a = lerp(5, 34, u) * D, hip: V = [0, 0.06 + 0.42 * Math.cos(a), -0.42 * Math.sin(a)], sh = mix([0, 0.71, 0.4], [0, 0.4, 0.26], u), arm = (j: number): Arm => ({ to: [0.12 * j, 0.475, 0.77], hint: [0.35 * j, -1, 0], hand: [Z, [-j, 0, 0]] })
      const leg = (j: number): Leg => ({ to: [0.1 * j, 0.07, -0.42], hint: [0, -1, 1], toe: [0, -0.025, -0.16] })
      const up = norm(sub(sh, hip)), dip = lerp(0, 0.16, u)
      return { hip, up: [add(up, [0, -dip, 0]), add(up, [0, dip, 0])], face: norm([0, -0.9, 0.55]), L: arm(1), R: arm(-1), l: leg(1), r: leg(-1) }
    } },
  thoracic: { beat: [1.6, 1.4, 1.3, 0.5], yaw: 72, muscles: both('back'), names: 'upper back', stretch: true, path: [mid('earL', 'earR')], props: chair(-0.02, 0.44, 0.86),
    pose: u => {
      const lean = lerp(6, -34, u), high = tip(lean), face: V = [0, -Math.sin(lean * D), Math.cos(lean * D)], hip: V = [0, 0.535, -0.03], sh = add(add(hip, mul(tip(-2), 0.27)), mul(high, 0.23)), ear = add(sh, mul(high, 0.17))
      const arm = (j: number): Arm => ({ to: add(ear, add([0.105 * j, 0, 0], add(mul(face, -0.085), mul(high, -0.05)))), hint: add([j, 0, 0], add(mul(face, 0.75), mul(high, 0.35))), hand: [add([-j, 0, 0], mul(high, 0.35)), face] }), leg = (j: number): Leg => ({ to: [0.12 * j, 0.08, 0.42], hint: [0, 1, 0.6] })
      return { hip, up: [tip(-2), high], head: mul(high, 0.17), face, L: arm(1), R: arm(-1), l: leg(1), r: leg(-1) }
    } },
  chinTuck: { beat: [1.1, 1.8, 1, 0.6], yaw: 78, upper: true, muscles: both('neck'), names: 'front of the neck', path: [J('nose')],
    pose: u => ({ hip: [0, 0.915, 0], up: tip(1), head: [0, lerp(0.158, 0.172, u), lerp(0.062, -0.012, u)], face: [0, lerp(0.03, -0.06, u), 1], ...hang([0, 0.915, 0], tip(1)), ...stand() }) },
  doorway: { beat: [2, 2.5, 1.2, 0.5], yaw: -52, muscles: [['chest', 'L'], ['delts', 'L']], names: 'front of the shoulder', stretch: true, path: [J('shoulderR')], props: [{ at: [0.1, 1, 0.33], size: [0.1, 2, 0.12] }],
    pose: u => {
      // The forearm stays on the frame while the body turns away around the elbow.
      const a = lerp(-4, 52, u) * D, left: V = [Math.cos(a), 0, Math.sin(a)], front: V = [-Math.sin(a), 0, Math.cos(a)], E: V = [0.21, 1.145, 0.02], c = sub(E, mul(left, 0.215)), at = (x: number, y: number, z: number): V => { const p = add(c, add(mul(left, x), mul(front, z))); return [p[0], y, p[2]] }
      const foot = add(mul(front, 0.15), [0, -0.06, 0])
      return { hip: at(0, 0.915, 0), up: Y, left, L: { to: [0.2, 1.155, 0.27], hint: sub(E, at(0.18, 1.415, 0)), hand: [Z, neg(X)] }, R: { to: at(-0.23, 0.9, 0.04), hint: neg(front) }, l: { to: at(0.1, 0.08, 0), hint: front, toe: foot }, r: { to: at(-0.1, 0.08, 0), hint: front, toe: foot } }
    } },
  crossBody: { beat: [1.8, 2.6, 1.1, 0.5], yaw: 14, upper: true, muscles: [['delts', 'L']], names: 'back of the shoulder', stretch: true, path: [J('elbowL')],
    pose: u => {
      const S: V = [0.18, 1.415, 0], dir = norm(mix([-0.42, -0.08, 0.9], [-0.86, -0.04, 0.56], u)), hand: [V, V] = [norm([0.45, 0.85, 0.05]), norm([0.15, 0, -1])], hold = add(S, add(mul(dir, 0.235), [-0.02, -0.075, 0.05]))
      return { hip: [0, 0.915, 0], up: Y, L: { to: add(S, mul(dir, 0.525)), hint: [0, -1, 0.2] }, R: { to: hold, hint: [-1, -0.7, 0.25], hand }, ...stand() }
    } },
  bandRotation: { beat: [1.3, 0.5, 1.5, 0.4], yaw: 22, upper: true, muscles: [['delts', 'L']], names: 'small muscles around the shoulder', path: [J('wristL')], props: [{ at: [-0.56, 1, 0.2], size: [0.06, 2, 0.06] }],
    pose: u => {
      const a = lerp(-52, 42, u) * D, E: V = [0.205, 1.14, 0.03], dir: V = [Math.sin(a), 0, Math.cos(a)]
      return { hip: [0, 0.915, 0], up: Y, L: { to: add(E, mul(dir, 0.25)), hint: sub(E, [0.18, 1.415, 0]), hand: [dir, [-Math.cos(a), 0, Math.sin(a)]] }, R: onHips([0, 0.915, 0], Y).R, ...stand() }
    },
    straps: w => [{ a: add(w[LM.wristL], mul(norm(sub(w[LM.wristL], w[LM.elbowL])), 0.08)), b: [-0.53, 1.14, 0.2], wide: 0.035, color: BAND }] },
  hamStretch: { beat: [1.8, 2.6, 1.1, 0.5], yaw: 106, muscles: [['hams', 'L']], names: 'back of the raised thigh', stretch: true, path: [mid('shoulderL', 'shoulderR')], props: [{ at: [0.1, 0.09, 0.52], size: [0.42, 0.18, 0.32] }],
    pose: u => {
      const hip: V = [0, 0.905, lerp(0, -0.09, u)], up = tip(lerp(4, 46, u))
      return { hip, up, face: norm([0, lerp(0, -0.5, u), 1]), ...onHips(hip, up), l: { to: [0.1, 0.235, 0.44], hint: [0, 1, 1], toe: [0, 0.135, 0.09] }, r: { to: [-0.1, 0.08, -0.02], hint: Z } }
    } },
  hipSwitch: { beat: [1.3, 0.5, 1.2, 0.3], swap: true, yaw: 24, pitch: 0.3, muscles: both('glutes', 'hipFront'), names: 'deep in the hips', stretch: true, path: [J('kneeL'), J('kneeR')],
    pose: (u, v) => {
      const a = 74 * (u - v) * D, hint: V = [Math.sin(a), Math.cos(a), 0], leg = (j: number): Leg => ({ to: [0.25 * j, 0.075, 0.52], hint, toe: [0.15 * Math.sin(a * 0.5) + 0.03 * j, -0.05, 0.14] }), arm = (j: number): Arm => ({ to: [0.27 * j, 0.045, -0.4], hint: [0.6 * j, 0.2, -1], hand: [norm([0.7 * j, 0, -0.7]), neg(Y)] })
      return { hip: [0, 0.13, 0], up: tip(-22), face: [0, 0, 1], L: arm(1), R: arm(-1), l: leg(1), r: leg(-1) }
    } },
  figure4: { beat: [2, 2.6, 1.3, 0.4], yaw: -48, pitch: 0.32, muscles: [['glutes', 'L']], names: 'deep in the buttock', stretch: true, path: [J('kneeR')],
    pose: u => {
      const hip: V = [0, 0.12, 0.05], H = sub(hip, mul(X, 0.1)), foot = mix([-0.1, 0.085, 0.47], [-0.1, 0.58, 0.34], u), hint: V = [0, 1, -0.6], [knee] = reach(H, foot, 0.42, 0.42, hint), thigh = norm(sub(knee, H)), over = norm(cross(thigh, X))
      const top = dot(over, [0, 0.3, -1]) > 0 ? over : neg(over), hold = add(H, add(mul(thigh, 0.24), mul(top, -0.1)))
      return { ...BACK, hip, L: { to: mix(onBack(1).to, add(hold, [0.1, 0, 0]), Math.min(1, u * 1.4)), hint: [1, -0.3, 0], hand: [norm([-0.6, 0.3, 0.7]), norm([0, 0.5, -0.8])] }, R: { to: mix(onBack(-1).to, add(hold, [-0.1, 0, 0]), Math.min(1, u * 1.4)), hint: [-1, -0.3, 0], hand: [norm([0.6, 0.3, 0.7]), norm([0, 0.5, -0.8])] },
        l: { to: add(knee, add(mul(thigh, -0.09), add(mul(top, 0.1), [-0.09, 0, 0]))), hint: [1, 0.25, 0.5], toe: add([-0.1, 0, 0], mul(top, 0.12)) }, r: { to: foot, hint, toe: mix(TOE, [0, 0.05, 0.155], u) } }
    } },
  bridge: { beat: [1.3, 1.6, 1.5, 0.4], yaw: 72, pitch: 0.2, muscles: both('glutes'), names: 'buttocks', path: [mid('hipL', 'hipR')],
    pose: u => {
      const y = lerp(0.125, 0.355, u), hip: V = [0, y, -0.45 + Math.sqrt(0.25 - (y - 0.12) ** 2)], leg = (j: number): Leg => ({ to: [0.11 * j, 0.08, 0.4], hint: [0, 1, 0.3] })
      return { ...BACK, hip, up: sub([0, 0.12, -0.45], hip), head: [0, -0.01, -0.175], L: onBack(1), R: onBack(-1), l: leg(1), r: leg(-1) }
    } },
  openBook: { beat: [2, 1.2, 1.7, 0.4], yaw: 38, pitch: 0.72, muscles: [['chest', 'R'], ['back', 'both']], names: 'chest and upper back', stretch: true, path: [J('wristR')], props: [{ at: [0.63, 0.05, 0], size: [0.3, 0.1, 0.4] }],
    pose: u => {
      const r = 72 * u * D, b = lerp(4, 172, u) * D, f = 74 * u * D, chest: V = [0, -Math.cos(r), Math.sin(r)], hip: V = [-0.05, 0.18, 0], sy = lerp(0.235, 0.175, u), up: V = [1, (sy - hip[1]) / 0.5, 0], sh = add(hip, mul(norm(up), 0.5)), top = sub(sh, mul(chest, 0.18))
      return { ...SIDE, hip, up, chest, head: [0.18, 0.195 - sy + 0.01 * u, 0.01], face: [0, Math.sin(f), Math.cos(f)],
        L: { to: [sh[0], 0.055, 0.52], hint: [-0.3, 1, 0], hand: [Z, Y] }, R: { to: add(top, [0, 0.53 * Math.sin(b), 0.53 * Math.cos(b)]), hint: [-1, 0, 0] },
        l: { to: [-0.55, 0.06, 0.32], hint: [0.4, 0, 1], toe: [-0.05, 0, 0.15] }, r: { to: [-0.55, 0.165, 0.32], hint: [0.4, 0, 1], toe: [-0.05, 0, 0.15] } }
    } },
  towel: { beat: [1.8, 2.4, 1.1, 0.5], yaw: 196, upper: true, muscles: [['delts', 'L']], names: 'front of the lower shoulder', stretch: true, path: [J('wristL')],
    pose: u => ({ hip: [0, 0.915, 0], up: Y, L: { to: [0.05, lerp(1.08, 1.2, u), -0.165], hint: [1, -0.5, -0.5], hand: [norm([-0.35, 0.95, 0]), neg(Z)] }, R: { to: [-0.13, lerp(1.5, 1.6, u), -0.15], hint: [-0.7, 1, 0.1], hand: [norm([0.25, -0.95, 0]), Z] }, ...stand() }),
    straps: w => { const a = w[LM.wristR], b = w[LM.wristL]; return [{ a: add(a, [0.02, -0.04, -0.03]), b: add(b, [0.01, -0.12, -0.03]), wide: 0.075, color: CLOTH }] } },
  marching: { beat: [1, 1.6, 1, 0.25], swap: true, yaw: 50, muscles: both('glutes'), names: 'standing hip', path: [J('kneeL')], props: [{ at: [-0.5, 0.975, 0], size: [0.03, 1.95, 1.1], soft: true }],
    pose: (u, v) => {
      const hip: V = [0.03 * (v - u), 0.915, 0], leg = (j: number, k: number): Leg => ({ to: mix([0.1 * j, 0.08, 0], [0.1 * j, 0.5, 0.37], k), hint: Z, toe: mix(TOE, [0, -0.045, 0.155], k) }), a = hang(hip, Y), swing = (x: Arm, k: number): Arm => ({ ...x, to: add(x.to, [0, 0.07 * k, 0.2 * k]) })
      return { hip, up: Y, L: swing(a.L, v), R: swing(a.R, u), l: leg(1, u), r: leg(-1, v) }
    } },
}
/** Two steps to the left, then two back. Within a beat the leading foot moves first (`u` up), then the other joins it. */
const STEP = 0.24
function side(at: number, lead: number, trail: number): Pose {
  // `lead` and `trail` run 0..1 as each foot moves over.
  const x = (n: number) => at + STEP * n, lift = (n: number) => 0.045 * Math.sin(Math.PI * n), hip: V = [x((lead + trail) / 2), 0.79, -0.09], up = tip(22)
  return { hip, up, face: norm([0, -0.1, 1]), ...onHips(hip, up), l: { to: [x(lead) + 0.14, 0.08 + lift(lead), 0], hint: Z }, r: { to: [x(trail) - 0.14, 0.08 + lift(trail), 0], hint: Z } }
}
const smooth = (x: number) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u) }
/** The band walk travels, so it follows the clock rather than one movement there and back. */
function walk(sec: number, T: number): V[] {
  const n = (sec % T) / T * 8, i = Math.floor(n), k = smooth((n - i) * 1.15), at = [-1, -1, 0, 0, 1, 1, 0, 0][i] * STEP
  // Going left the left foot leads. Coming back, the right one does.
  return build(i < 4 ? side(at, i % 2 ? 1 : k, i % 2 ? k : 0) : side(at - STEP, i % 2 ? 1 - k : 1, i % 2 ? 0 : 1 - k))
}

export const isDemo = (id?: string): id is DemoId => !!id && Object.hasOwn(DEMOS, id)
export function demoScene(id: DemoId): Scene {
  const d = DEMOS[id], [a, b, c, e] = d.beat, one = a + b + c + e, loop = d.swap ? one * 2 : one
  const level = (t: number) => (t < 0 || t > one ? 0 : t < a ? smooth(t / a) : t < a + b ? 1 : 1 - smooth((t - a - b) / c))
  const world = id === 'bandWalk' ? (sec: number) => walk(sec, 6.4) : (sec: number) => { const t = ((sec % loop) + loop) % loop; return build(d.pose(level(t), d.swap ? level(t - one) : 0)) }
  return { loop: id === 'bandWalk' ? 6.4 : loop, still: id === 'bandWalk' ? 0.75 : a + b / 2, effort: id === 'bandWalk' ? [0, 0.8] : [0, a], yaw: d.yaw, pitch: d.pitch, upper: d.upper, world, muscles: d.muscles, names: d.names, stretch: d.stretch, path: d.path ?? [], weights: false, props: () => d.props ?? [], straps: d.straps }
}
