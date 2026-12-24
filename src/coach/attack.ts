import type { CoachId } from '../workout/moves'
import { LM, isFrontView, type Frame, type Pt, type Side } from '../pose/types'
import { HEALTHY, type Body, type V } from '../sim/body'
import { COACHED } from './coach'
import { simulateExercise } from './sim'

/** Test only: people doing exercises wrongly, filmed by a camera with real perspective. */
export interface Cam { name: string; /** Lens height, metres. */ high: number; /** Distance, metres. */ far: number; /** Degrees away from square-on. */ yaw: number }
export const CAMS: Cam[] = [{ name: 'low', high: 0.3, far: 2.6, yaw: 0 }, { name: 'table', high: 1, far: 2.6, yaw: 0 }, { name: 'turned', high: 0.7, far: 3, yaw: 15 }, { name: 'turned back', high: 0.7, far: 3, yaw: -15 }]
const D = Math.PI / 180
type World = V[]

export function film(world: World, id: CoachId, side: Side, cam: Cam, t: number, noise = 2, w = 1280, h = 720): Frame {
  const c = COACHED[id]!, front = isFrontView(c.like(side)), near: Side = c.sides && !front ? side : 'L', floor = !!c.floor
  const base = front ? 0 : near === 'L' ? 90 : -90, a = (base + cam.yaw) * D
  const right: V = [Math.cos(a), 0, -Math.sin(a)], to: V = [Math.sin(a), 0, Math.cos(a)], aim = floor ? 0.35 : 0.88
  const pitch = Math.atan2(cam.high - aim, cam.far), px = h * 0.42 * cam.far
  const seed = (i: number) => { const x = Math.sin((t / 1000 + 10) * 997 + i * 131.7) * 43758.5; return (x - Math.floor(x) - 0.5) * 2 * noise }
  const pts = world.map((p, i): Pt => {
    const x = p[0] * right[0] + p[2] * right[2], z = cam.far - (p[0] * to[0] + p[2] * to[2]), y = p[1] - cam.high
    const depth = z * Math.cos(pitch) - y * Math.sin(pitch), up = y * Math.cos(pitch) + z * Math.sin(pitch)
    return { x: w / 2 + x / depth * px + seed(i), y: h / 2 - up / depth * px + seed(i + 50), v: !front && i > 10 && (i % 2 ? 'L' : 'R') !== near ? 0.55 : 0.97 }
  })
  return { t, w, h, pts }
}

export const GOOD: Body = { ...HEALTHY, slKnee: 1, slSway: 3, lungeLean: 6 }
export const doing = (id: CoachId, side: Side = 'L', b: Partial<Body> = {}) => (sec: number): World => simulateExercise(id, side, sec, { ...GOOD, ...b }).world
const smooth = (u: number) => u * u * (3 - 2 * u)
export const cycle = (sec: number, T = 3.4) => { if (sec <= 0) return 0; const c = sec % T / T; return smooth(c < 0.45 ? c / 0.45 : c < 0.6 ? 1 : c < 0.9 ? 1 - (c - 0.6) / 0.3 : 0) }
export const mix = (a: World, b: World, u: number): World => a.map((p, i) => p.map((v, k) => v + (b[i][k] - v) * u) as V)
type P2 = [number, number] // z forward, y up
type Joint = 'ear' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'toe' | 'heel'
const WIDE: Record<Joint, number> = { ear: 0.075, shoulder: 0.18, elbow: 0.2, wrist: 0.2, hip: 0.1, knee: 0.1, ankle: 0.1, toe: 0.12, heel: 0.1 }
/** Both sides alike, given as a side view. */
export function posed(p: Record<Joint, P2>, wide: Partial<Record<Joint, number>> = {}, right: Partial<Record<Joint, P2>> = {}): World {
  const out: World = Array.from({ length: 33 }, () => [0, p.ear[1], p.ear[0] + 0.1] as V)
  for (const s of ['L', 'R'] as const) for (const j of Object.keys(p) as Joint[]) { const q = (s === 'R' && right[j]) || p[j]; out[LM[`${j}${s}` as keyof typeof LM]] = [(s === 'L' ? 1 : -1) * (wide[j] ?? WIDE[j]), q[1], q[0]] }
  for (const s of ['L', 'R'] as const) out[LM[`eye${s}` as keyof typeof LM]] = [s === 'L' ? 0.03 : -0.03, p.ear[1] + 0.03, p.ear[0] + 0.08]
  for (let i = 17; i < 23; i++) out[i] = [...out[i % 2 ? LM.wristL : LM.wristR]] as V
  return out
}
const knee = (h: P2, a: P2): P2 => { const dz = h[0] - a[0], dy = h[1] - a[1], d = Math.hypot(dz, dy), o = Math.sqrt(Math.max(0, 0.42 ** 2 - d * d / 4)); return [(h[0] + a[0]) / 2 + dy / d * o, (h[1] + a[1]) / 2 - dz / d * o] }
/** Standing with the feet planted: where the hips are, how the trunk leans, and where the hands go relative to the shoulder. */
export function standing(hip: P2, lean: number, o: { hand?: P2; elbow?: P2; knee?: P2; ankle?: P2; toe?: P2 } = {}): World {
  const a = lean * D, sh: P2 = [hip[0] + 0.5 * Math.sin(a), hip[1] + 0.5 * Math.cos(a)], an = o.ankle ?? [0, 0.08], add = (v: P2): P2 => [sh[0] + v[0], sh[1] + v[1]]
  return posed({ ear: [sh[0] + 0.17 * Math.sin(a) + 0.02, sh[1] + 0.17 * Math.cos(a)], shoulder: sh, elbow: add(o.elbow ?? [0, -0.28]), wrist: add(o.hand ?? [0, -0.53]), hip, knee: o.knee ?? knee(hip, an), ankle: an, toe: o.toe ?? [an[0] + 0.15, 0.02], heel: [an[0] - 0.05, Math.min(0.06, an[1])] })
}
export const UPRIGHT = standing([0, 0.915], 2)

/** Lying face down along z, head toward +z. */
export const prone = (o: { chest?: number; hip?: number; knee?: number; ankle?: number; elbow?: P2; wrist?: P2; flare?: number; hipZ?: number } = {}): World => {
  const c = o.chest ?? 0.12, h = o.hip ?? 0.11
  return posed({ ear: [0.79, c + 0.05], shoulder: [0.62, c], elbow: [0.62 + (o.elbow?.[0] ?? 0), o.elbow?.[1] ?? 0.04], wrist: [0.62 + (o.wrist?.[0] ?? 0.25), o.wrist?.[1] ?? 0.03], hip: [o.hipZ ?? 0.12, h], knee: [-0.3, o.knee ?? 0.08], ankle: [-0.72, o.ankle ?? 0.08], toe: [-0.8, 0.02], heel: [-0.74, 0.14] }, { elbow: o.flare ?? 0.2, wrist: o.flare ?? 0.2 })
}
const each = (w: World, on: (n: string, s: Side, p: V, k: number) => V | null): World => { const out = w.map(p => [...p] as V); for (const [name, i] of Object.entries(LM)) { const s = name.slice(-1) as Side, r = /[LR]$/.test(name) ? on(name.slice(0, -1), s, out[i], s === 'L' ? 1 : -1) : on(name, 'L', out[i], 0); if (r) out[i] = r } return out }
const UPPER = ['nose', 'eye', 'ear', 'shoulder', 'elbow', 'wrist'], HEAD = ['nose', 'eye', 'ear']
const roll = (w: World, names: string[], cx: number, cy: number, deg: number) => each(w, (n, _s, [x, y, z]) => names.includes(n) ? [cx + (x - cx) * Math.cos(deg * D) + (y - cy) * Math.sin(deg * D), cy - (x - cx) * Math.sin(deg * D) + (y - cy) * Math.cos(deg * D), z] : null)

export interface Attack { id: CoachId; name: string; side?: Side; /** The pose at each moment. */ does: (sec: number) => World; /** Already wrong before the set begins. */ early?: boolean; /** Good repetitions or seconds that may still count. */ allow?: number; /** Nothing sensible can be said, such as when standing still. */ quiet?: boolean }
const S0 = UPRIGHT
const rep = (deep: World, T?: number, from: World = S0) => (sec: number) => mix(from, deep, cycle(sec, T))
const holdIt = (to: World, from: World) => (sec: number) => mix(from, to, smooth(Math.min(1, Math.max(0, sec / 1.2))))
const plank0 = doing('plank')(-1), push0 = doing('pushup')(-1), press0 = doing('press')(-1)
const sphinx = prone({ chest: 0.31, hipZ: 0.16, elbow: [0, 0.03] }), KNEEL = standing([0.3, 0.48], 5, { knee: [0.38, 0.06], ankle: [-0.02, 0.08], toe: [-0.1, 0.02] })
const flatArms = { FLAT: prone(), 'arms out to the sides': prone({ flare: 0.46, wrist: [0.2, 0.03] }), 'arms along the body': prone({ elbow: [-0.27, 0.08], wrist: [-0.5, 0.05], flare: 0.25 }), 'arms ahead': prone({ elbow: [0.27, 0.06], wrist: [0.5, 0.04] }), 'chest a little up': prone({ chest: 0.2, elbow: [0.05, 0.03] }) }
const legSwap = (id: CoachId) => (sec: number) => doing(id, 'R')(sec)
/** Arms straight, raised by `deg`: forward (`out` 0) or sideways (1). */
const arms = (w: World, deg: (s: Side) => number, out: number) => each(w, (n, s, _p, k) => { if (n !== 'elbow' && n !== 'wrist') return null; const sh = w[LM[`shoulder${s}`]], l = n === 'elbow' ? 0.28 : 0.53, a = deg(s) * D; return [sh[0] + k * (0.03 + l * Math.sin(a) * out), sh[1] - l * Math.cos(a), sh[2] + l * Math.sin(a) * (1 - out)] })
const FEET: number[] = [LM.ankleR, LM.toeR, LM.heelR]
const lowerBody = (w: World, dy: number) => each(w, (n, _s, [x, y, z]) => ['ankle', 'toe', 'heel'].includes(n) ? null : n === 'knee' ? [x, y - dy / 2, z + Math.sqrt(dy) * 0.4] : [x, y - dy, z])

export const ATTACKS: Attack[] = [
  // Plank: the reported bug first.
  ...Object.entries(flatArms).flatMap(([n, w]): Attack[] => [{ id: 'plank', name: `drops to lying, ${n}`, does: holdIt(w, plank0), allow: 1 }, { id: 'plank', name: `lying from the start, ${n}`, does: () => w, early: true, allow: 0, quiet: true }]),
  { id: 'plank', name: 'hips on the floor, propped on forearms', does: holdIt(sphinx, plank0), allow: 1 },
  { id: 'plank', name: 'hips on the floor from the start', does: () => sphinx, early: true, allow: 0, quiet: true },
  { id: 'plank', name: 'half propped, belly down', does: holdIt(prone({ chest: 0.24, elbow: [0.12, 0.03] }), plank0), allow: 2 },
  { id: 'plank', name: 'on hands and knees', does: holdIt(posed({ ear: [0.79, 0.62], shoulder: [0.62, 0.56], elbow: [0.62, 0.29], wrist: [0.62, 0.03], hip: [0.13, 0.5], knee: [0.13, 0.06], ankle: [-0.28, 0.08], toe: [-0.36, 0.02], heel: [-0.3, 0.13] }), plank0), allow: 1 },
  { id: 'plank', name: 'child’s pose', does: holdIt(posed({ ear: [0.55, 0.14], shoulder: [0.4, 0.2], elbow: [0.65, 0.06], wrist: [0.88, 0.03], hip: [-0.05, 0.3], knee: [0.12, 0.06], ankle: [-0.28, 0.08], toe: [-0.36, 0.02], heel: [-0.3, 0.13] }), plank0), allow: 1 },
  { id: 'plank', name: 'hips high', does: doing('plank', 'L', { sag: -36 }), allow: 2 }, { id: 'plank', name: 'hips sagging', does: doing('plank', 'L', { sag: 20 }), allow: 2 },
  { id: 'plank', name: 'resting between', does: sec => (sec % 6 < 3 ? plank0 : prone()), allow: 18 },
  // Push-up
  { id: 'pushup', name: 'lying and only moving the arms', does: sec => mix(prone({ elbow: [0.27, 0.06], wrist: [0.5, 0.04] }), prone({ elbow: [-0.1, 0.12], wrist: [0.12, 0.03] }), cycle(sec)) },
  { id: 'pushup', name: 'the same from the start', does: sec => mix(prone({ elbow: [0.27, 0.06], wrist: [0.5, 0.04] }), prone({ elbow: [-0.1, 0.12], wrist: [0.12, 0.03] }), cycle(sec)), early: true, quiet: true },
  { id: 'pushup', name: 'hips stay on the floor, chest goes up and down', does: sec => mix(prone({ chest: 0.5, hipZ: 0.24, elbow: [-0.02, 0.28], wrist: [0, 0.03] }), prone({ elbow: [-0.2, 0.2], wrist: [0, 0.03] }), cycle(sec)) },
  { id: 'pushup', name: 'arms bend but hips and chest do not lower', does: sec => { const a = push0, b = each(push0, (n, _s, [x, y, z]) => n === 'elbow' ? [x, y + 0.02, z - 0.2] : null); return mix(a, b, cycle(sec)) } },
  { id: 'pushup', name: 'half way', does: doing('pushup', 'L', { pushElbow: 120 }) }, { id: 'pushup', name: 'hips high', does: doing('pushup', 'L', { sag: -36 }) }, { id: 'pushup', name: 'hips sagging', does: doing('pushup', 'L', { sag: 22 }) },
  { id: 'pushup', name: 'nodding the head', does: rep(each(push0, (n, _s, [x, y, z]) => HEAD.includes(n) ? [x, y - 0.12, z] : null), 3.4, push0) },
  { id: 'pushup', name: 'rocking back and forth', does: rep(each(push0, (n, _s, [x, y, z]) => /ankle|toe|heel|wrist/.test(n) ? null : [x, y - 0.02, z - 0.12]), 3.4, push0) },
  // Squats
  ...(['squat', 'gobletSquat'] as const).flatMap((id): Attack[] => [
    { id, name: 'kneeling down', does: rep(KNEEL) }, { id, name: 'sitting on the floor', does: rep(standing([-0.3, 0.12], 5, { knee: [0.02, 0.4] })) },
    { id, name: 'a small knee dip', does: rep(standing([-0.05, 0.8], 12)) }, { id, name: 'bowing', does: rep(standing([-0.2, 0.86], 70)) },
    { id, name: 'folded over at the bottom', does: rep(standing([-0.25, 0.5], 72)) }, { id, name: 'rising only half way', does: sec => mix(S0, standing([-0.25, 0.5], 35), sec < 1.5 ? smooth(Math.max(0, sec) / 1.5) : 0.55 + 0.45 * cycle(sec - 1.5 + 1.7)) },
    { id, name: 'staying at the bottom', does: holdIt(standing([-0.25, 0.5], 35), S0) }, { id, name: 'lunging', does: doing('splitSquat') },
    { id, name: 'on one leg', does: rep(standing([-0.2, 0.55], 38, {}).map((p, i) => FEET.includes(i) ? [p[0], p[1] + 0.12, p[2] + 0.5] as V : i === LM.kneeR ? [p[0], p[1] + 0.1, p[2] + 0.1] as V : p)) },
  ]),
  // Hinges
  ...(['hinge', 'rdl'] as const).flatMap((id): Attack[] => [
    { id, name: 'squatting', does: rep(standing([-0.25, 0.5], 40)) }, { id, name: 'half squatting', does: rep(standing([-0.2, 0.68], 35)) }, { id, name: 'kneeling down', does: rep(KNEEL) },
    { id, name: 'kneeling, then bowing', does: sec => mix(KNEEL, standing([0.2, 0.46], 60, { knee: [0.38, 0.06], ankle: [-0.02, 0.08], toe: [-0.1, 0.02] }), cycle(sec)), early: true, quiet: true },
    { id, name: 'sitting, then leaning', does: sec => mix(standing([-0.4, 0.5], 5), standing([-0.4, 0.5], 60), cycle(sec)), early: true, quiet: true },
    { id, name: 'a small nod forward', does: rep(standing([-0.08, 0.9], 22)) }, { id, name: 'leaning back', does: rep(standing([0.08, 0.9], -25)) },
    { id, name: 'staying bent over', does: holdIt(standing([-0.25, 0.86], 65), S0) }, { id, name: 'reaching down with the arms only', does: rep(standing([0, 0.915], 6, { hand: [0.4, -0.35], elbow: [0.2, -0.2] })) },
  ]),
  { id: 'rdl', name: 'weight swung forward', does: doing('rdl', 'L', { barOut: 0.28 }) },
  // Split squat
  { id: 'splitSquat', name: 'the other leg in front', does: sec => { const w = doing('splitSquat', 'L')(sec); return w.map((_p, i) => { const j = i < 11 ? i : i % 2 ? i + 1 : i - 1; return [i < 11 ? w[i][0] : -w[j][0], w[j][1], w[j][2]] as V }) }, allow: 6 },
  { id: 'splitSquat', name: 'feet together', does: rep(standing([-0.25, 0.5], 20)) }, { id: 'splitSquat', name: 'tipping forward', does: doing('splitSquat', 'L', { lungeLean: 40 }) }, { id: 'splitSquat', name: 'tiny dips', does: doing('splitSquat', 'L', { lunge: 45 }) },
  { id: 'splitSquat', name: 'only leaning forward', does: sec => { const w = doing('splitSquat')(-1), h = w[LM.hipL], a = 45 * D * cycle(sec); return each(w, (n, _s, [x, y, z]) => UPPER.includes(n) ? [x, h[1] + (y - h[1]) * Math.cos(a) - (z - h[2]) * Math.sin(a), h[2] + (z - h[2]) * Math.cos(a) + (y - h[1]) * Math.sin(a)] : null) } },
  // One leg
  ...(['miniSquat', 'stepDown', 'singleLeg'] as const).map((id): Attack => ({ id, name: 'the wrong leg', does: legSwap(id), allow: id === 'singleLeg' ? 1 : 0 })),
  ...(['miniSquat', 'stepDown'] as const).flatMap((id): Attack[] => [
    { id, name: 'squatting on two legs', does: doing('squat') }, { id, name: 'knee caving in', does: doing(id, 'L', { slKnee: 13 }) }, { id, name: 'leaning over', does: doing(id, 'L', { slSway: 24 }) },
    { id, name: 'bowing on one leg', does: sec => { const w = doing(id)(1), h = w[LM.hipL], a = 75 * D * cycle(sec); return each(w, (n, _s, [x, y, z]) => UPPER.includes(n) ? [x, h[1] + (y - h[1]) * Math.cos(a), z + (y - h[1]) * Math.sin(a)] : null) } },
    { id, name: 'waving the free foot', does: sec => each(doing(id)(1), (n, s, [x, y, z]) => s === 'R' && ['ankle', 'toe', 'heel'].includes(n) ? [x, y + 0.2 * cycle(sec), z - 0.1 * cycle(sec)] : null) },
  ]),
  { id: 'singleLeg', name: 'both feet down', does: () => doing('singleLeg')(-1), allow: 1 }, { id: 'singleLeg', name: 'foot tapping the floor', does: sec => (sec % 1.5 < 0.5 ? doing('singleLeg')(3) : doing('singleLeg')(-1)), allow: 12 },
  { id: 'singleLeg', name: 'leaning far over', does: sec => roll(doing('singleLeg')(3), UPPER, 0, 0.92, 25 * smooth(Math.min(1, Math.max(0, sec)))), allow: 1 }, { id: 'singleLeg', name: 'knee deeply bent', does: sec => lowerBody(doing('singleLeg')(3), 0.14 * smooth(Math.min(1, Math.max(0, sec)))).map((p, i) => FEET.includes(i) ? [p[0], p[1], p[2]] as V : p), allow: 2 },
  // Knee to wall
  { id: 'kneeToWall', name: 'only leaning the trunk', does: sec => { const w = doing('kneeToWall')(-1), h = w[LM.hipL], a = 35 * D * cycle(sec); return each(w, (n, _s, [x, y, z]) => UPPER.includes(n) ? [x, h[1] + (y - h[1]) * Math.cos(a), z + (y - h[1]) * Math.sin(a)] : null) } },
  { id: 'kneeToWall', name: 'heel coming up', does: sec => { const w = doing('kneeToWall')(-1), k = cycle(sec), g = (n: string, v: V): V => n === 'heel' ? [v[0], v[1] + 0.12 * k, v[2] + 0.04 * k] : n === 'ankle' ? [v[0], v[1] + 0.09 * k, v[2] + 0.05 * k] : n === 'knee' ? [v[0], v[1] - 0.02 * k, v[2] + 0.26 * k] : v; return each(w, (n, s, p) => s === 'L' && /heel|ankle|knee/.test(n) ? g(n, p) : null) } },
  { id: 'kneeToWall', name: 'rocking a tiny bit', does: doing('kneeToWall', 'L', { ankleMax: 14 }) },
  // Wall angel and press
  ...(['wallAngel', 'press'] as const).flatMap((id): Attack[] => { const a = id === 'press' ? press0 : doing('wallAngel')(-1); return [
    { id, name: 'raising the arms forward', does: sec => arms(a, () => 8 + 165 * cycle(sec), 0) }, { id, name: 'to shoulder height only', does: sec => arms(a, () => 8 + 80 * cycle(sec), 1) },
    { id, name: 'one arm only', does: sec => arms(a, s => (s === 'L' ? 8 + 160 * cycle(sec) : 8), 1) }, { id, name: 'shrugging', does: rep(each(a, (n, _s, [x, y, z]) => /shoulder|elbow|wrist/.test(n) ? [x, y + 0.07, z] : null), 3.4, a) },
    { id, name: 'squatting instead', does: sec => lowerBody(a, 0.3 * cycle(sec)) },
  ] }),
  { id: 'wallAngel', name: 'leaning side to side', does: sec => roll(doing('wallAngel')(-1), UPPER, 0, 0.92, 30 * cycle(sec)) },
  { id: 'press', name: 'half way', does: doing('press', 'L', { pressTop: 115 }) }, { id: 'press', name: 'one arm lagging', does: doing('press', 'L', { pressLag: 55 }) },
  { id: 'press', name: 'bouncing it up with the legs', does: sec => { const c = Math.max(0, sec) % 3.4 / 3.4, dip = c < 0.2 ? Math.sin(c / 0.2 * Math.PI) * 0.14 : 0; return lowerBody(doing('press')(sec), dip) } },
  { id: 'press', name: 'leaning sideways', does: sec => roll(doing('press')(sec), UPPER, 0, 0.92, 16 * cycle(sec)) },
  // Curl
  { id: 'curl', name: 'half way', does: doing('curl', 'L', { curlTop: 80 }) }, { id: 'curl', name: 'swinging', does: doing('curl', 'L', { curlSwing: 18 }) }, { id: 'curl', name: 'elbows forward', does: doing('curl', 'L', { curlDrift: 45 }) },
  { id: 'curl', name: 'raising straight arms', does: sec => arms(S0, () => 5 + 85 * cycle(sec), 0) }, { id: 'curl', name: 'squatting while curling', does: sec => { const u = cycle(sec); return standing([-0.25 * u, 0.915 - 0.4 * u], 2 + 30 * u, { elbow: [0.02, -0.28], hand: [0.02 + 0.2 * Math.sin(u * 2.3), -0.28 - 0.25 * Math.cos(u * 2.4)] }) } },
  { id: 'curl', name: 'bowing while curling', does: sec => { const u = cycle(sec); return standing([-0.12 * u, 0.915 - 0.03 * u], 2 + 45 * u, { elbow: [0.02, -0.28], hand: [0.02 + 0.2 * Math.sin(u * 2.3), -0.28 - 0.25 * Math.cos(u * 2.4)] }) } },
  // Stretches
  { id: 'sideStretch', name: 'the wrong way', does: doing('sideStretch', 'R'), allow: 1 }, { id: 'sideStretch', name: 'pushing the hips out', does: sec => { const u = smooth(Math.min(1, Math.max(0, sec / 1.5))); return each(doing('sideStretch')(sec), (n, _s, [x, y, z]) => n === 'hip' ? [x - 0.2 * u, y, z] : n === 'knee' ? [x - 0.1 * u, y, z] : UPPER.includes(n) ? [x - 0.2 * u, y, z] : null) }, allow: 1 },
  { id: 'sideStretch', name: 'tilting only the head', does: doing('neckStretch'), allow: 1 }, { id: 'sideStretch', name: 'leaning the whole body', does: sec => roll(S0, [...UPPER, 'hip', 'knee'], 0, 0.08, 14 * smooth(Math.min(1, Math.max(0, sec)))), allow: 1 }, { id: 'sideStretch', name: 'bending one knee', does: sec => { const u = smooth(Math.min(1, Math.max(0, sec))); return each(roll(S0, UPPER, 0, 0.92, 16 * u), (n, s, [x, y, z]) => n === 'hip' ? [x, y - (s === 'L' ? 0.09 : 0.03) * u, z] : n === 'knee' && s === 'L' ? [x, y - 0.05 * u, z + 0.2 * u] : UPPER.includes(n) ? [x, y - 0.06 * u, z] : null) }, allow: 1 },
  { id: 'neckStretch', name: 'the wrong way', does: doing('neckStretch', 'R'), allow: 1 }, { id: 'neckStretch', name: 'leaning the trunk instead', does: doing('sideStretch'), allow: 1 },
  { id: 'neckStretch', name: 'turning the head', does: sec => { const a = 60 * D * smooth(Math.min(1, Math.max(0, sec))); return each(doing('neckStretch')(-1), (n, _s, [x, y, z]) => HEAD.includes(n) ? [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)] : null) }, allow: 1 },
  { id: 'neckStretch', name: 'looking down', does: sec => { const u = smooth(Math.min(1, Math.max(0, sec))); return each(doing('neckStretch')(-1), (n, _s, [x, y, z]) => HEAD.includes(n) ? [x, y - 0.06 * u, z + 0.1 * u] : null) }, allow: 1 },
  { id: 'neckStretch', name: 'hiking the shoulder up to the ear', does: sec => { const u = smooth(Math.min(1, Math.max(0, sec))); return each(doing('neckStretch')(sec), (n, s, [x, y, z]) => s === 'L' && /shoulder|elbow|wrist/.test(n) ? [x, y + 0.09 * u, z] : null) }, allow: 1 },
]
