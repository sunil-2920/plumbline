import { isFrontView, LM, type Frame, type Pt } from '../pose/types'
import type { PoseId as CheckId } from '../analysis/checks'

/** A made-up person with known angles. Used for the demo figures, for tests, and for trying the app without a camera. */
export interface Body { shin: number; ankleMax: number; trunk: number; kneeInL: number; kneeInR: number; shift: number; heel: number; arm: number; arch: number; head: number; shoulderTilt: number; hipTilt: number; hold: number; er: number; ir: number; ham: number; hipIr: number; hipEr: number; hipExt: number; bendL: number; bendR: number; neckL: number; neckR: number; fold: number; step: number; stepDiff: number; cadence: number; walkLean: number; lunge: number; lungeLean: number; slKnee: number; slHip: number; slSway: number; armL: number; armR: number; backL: number; backR: number
  // Workout form, each with a sound default: hip sag in degrees (negative is hips high), elbow angle at the bottom of a push-up and the top of a press,
  // how far the right arm lags, curl lean-back, elbow drift and top, hinge angle and knee bend, and how far the weight swings forward in metres.
  sag?: number; pushElbow?: number; pressTop?: number; pressLag?: number; curlSwing?: number; curlDrift?: number; curlTop?: number; rdl?: number; rdlKnee?: number; barOut?: number }
export const HEALTHY: Body = { shin: 32, ankleMax: 41, trunk: 36, kneeInL: 0, kneeInR: 0, shift: 0, heel: 0, arm: 172, arch: 3, head: 10, shoulderTilt: 0.5, hipTilt: 0.3, hold: 99, er: 92, ir: 65, ham: 170, hipIr: 36, hipEr: 38, hipExt: 18, bendL: 29, bendR: 28, neckL: 40, neckR: 41, fold: 84, step: 74, stepDiff: 0, cadence: 108, walkLean: 3, lunge: 95, lungeLean: 8, slKnee: 2, slHip: 2, slSway: 3, armL: 168, armR: 166, backL: 60, backR: 62 }
export const STIFF: Body = { shin: 18, ankleMax: 25, trunk: 58, kneeInL: 13, kneeInR: 3, shift: 0, heel: 14, arm: 148, arch: 14, head: 27, shoulderTilt: 4, hipTilt: 0.3, hold: 7, er: 62, ir: 33, ham: 142, hipIr: 15, hipEr: 25, hipExt: 4, bendL: 28, bendR: 14, neckL: 38, neckR: 22, fold: 45, step: 48, stepDiff: 18, cadence: 74, walkLean: 11, lunge: 62, lungeLean: 32, slKnee: 14, slHip: 10, slSway: 13, armL: 130, armR: 166, backL: 58, backR: 22, sag: 24, pushElbow: 125, pressTop: 172, pressLag: 45, curlSwing: 18, curlDrift: 10, curlTop: 140, rdl: 55, rdlKnee: 20, barOut: 0.25 }

export type V = [number, number, number] // x: person's left, y: up, z: forward. Metres.
const R = Math.PI / 180, SHIN = 0.42, THIGH = 0.42, TRUNK = 0.5
// Ankle to toe: its length, and its slope when the foot is flat.
const AT = Math.hypot(0.15, 0.06), FLAT = Math.atan2(0.06, 0.15)
const smooth = (u: number) => u * u * (3 - 2 * u)

/** Where the knee sits when hip and ankle are given: legs keep their length and knees bend forward. */
function bendKnee(h: V, a: V): V {
  const dy = h[1] - a[1], dz = h[2] - a[2], d = Math.hypot(dy, dz), out = Math.sqrt(Math.max(0, SHIN * SHIN - d * d / 4))
  return [(h[0] + a[0]) / 2, (h[1] + a[1]) / 2 - dz / d * out, (h[2] + a[2]) / 2 + dy / d * out]
}
/** One way, hold, then the other way: matches the two halves of a range check. */
const swing = (sec: number, a: number, b: number) => sec <= 0 ? 0 : sec < 3 ? a * smooth(sec / 3) : sec < 7 ? a : sec < 10 ? a + (b - a) * smooth((sec - 7) / 3) : b

/** Seconds into the movement (negative while getting ready) → a body picture. */
export function simulate(id: CheckId, sec: number, b: Body = HEALTHY, w = 1280, h = 720, noise = 0): Frame & { world: V[] } {
  const moving = sec > 0
  const cyc = moving ? (sec % 3.4) / 3.4 : 0
  const down = (id.startsWith('squat') || id.startsWith('lunge')) && moving ? smooth(cyc < 0.45 ? cyc / 0.45 : cyc < 0.6 ? 1 : cyc < 0.9 ? 1 - (cyc - 0.6) / 0.3 : 0) : 0
  const ramp = moving ? smooth(Math.min(1, sec / 3)) : 0
  const lunge = id.startsWith('ankle')
  const front: 'L' | 'R' = id === 'ankleR' ? 'R' : 'L'
  const lifted = id === 'balanceL' ? 'R' : id === 'balanceR' ? 'L' : null
  const lift = lifted && sec > 0.5 && sec < 0.5 + b.hold ? 1 : 0
  const pts: V[] = Array.from({ length: 33 }, () => [0, 0, 0])
  const set = (n: string, s: 'L' | 'R', v: V) => { pts[LM[`${n}${s}` as keyof typeof LM]] = v }

  const shinA = (lunge ? 8 + ramp * (b.ankleMax - 8) : down * b.shin) * R
  const thighA = (lunge ? 12 + ramp * 30 : down * 88) * R
  const lean = (down * b.trunk - (id === 'overhead' ? ramp * b.arch : 0)) * R
  const lifting = down * b.heel * R
  const hipY = 0.02 + AT * Math.sin(FLAT + lifting) + SHIN * Math.cos(shinA) + THIGH * Math.cos(thighA)
  const hipZ = 0.15 - AT * Math.cos(FLAT + lifting) + SHIN * Math.sin(shinA) - THIGH * Math.sin(thighA)
  const hipX = down * b.shift / 100 * (SHIN + THIGH)
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1
    const wide = id.startsWith('squat') ? 0.17 : 0.1
    const inward = down * (s === 'L' ? b.kneeInL : b.kneeInR) / 100 * (SHIN + THIGH)
    const hip: V = [hipX + k * 0.1, hipY + k * 0.1 * Math.tan(b.hipTilt * R), hipZ]
    let pitch = down * b.heel * R
    let ankle: V = [k * wide, 0.02 + AT * Math.sin(FLAT + pitch), 0.15 - AT * Math.cos(FLAT + pitch)]
    let knee: V = [k * wide - k * inward, ankle[1] + SHIN * Math.cos(shinA), ankle[2] + SHIN * Math.sin(shinA)]
    if (lunge && s !== front) { ankle = [k * 0.1, 0.11, -0.55]; knee = [k * 0.1, 0.42, -0.22]; pitch = 0.3 }
    if (lift && s === lifted) { ankle = [k * 0.1, 0.3, -0.25]; knee = [k * 0.1, 0.5, 0.08] }
    const flat = !(lunge && s !== front) && !(lift && s === lifted)
    const toe: V = flat ? [ankle[0] + k * 0.03, 0.02, 0.15] : [ankle[0] + k * 0.03, ankle[1] - 0.06, ankle[2] + 0.15]
    const heel: V = [ankle[0], toe[1] + 0.21 * Math.sin(pitch), toe[2] - 0.21 * Math.cos(pitch)]
    set('hip', s, hip); set('knee', s, knee); set('ankle', s, ankle); set('heel', s, heel); set('toe', s, toe)
    const sh: V = [hipX + k * 0.18, hipY + TRUNK * Math.cos(lean) + k * 0.18 * Math.tan(b.shoulderTilt * R), hipZ + TRUNK * Math.sin(lean)]
    const armA = (id === 'overhead' ? 5 + ramp * (b.arm - 5) : 5 + down * 80) * R
    // Arm angle is measured from the trunk, so it turns with it.
    const dir = armA - lean
    const seg = (l: number): V => [sh[0] + k * 0.02, sh[1] - l * Math.cos(dir), sh[2] + l * Math.sin(dir)]
    set('shoulder', s, sh); set('elbow', s, seg(0.28)); set('wrist', s, seg(0.53))
    const neck = 0.17, ha = b.head * R
    const mid = hipY + TRUNK * Math.cos(lean)
    set('ear', s, [hipX + k * 0.075, mid + neck * Math.cos(ha), sh[2] + neck * Math.sin(ha)])
    set('eye', s, [hipX + k * 0.03, mid + 0.21, sh[2] + neck * Math.sin(ha) + 0.08])
  }
  const ear = pts[LM.earL]
  pts[LM.nose] = [hipX, ear[1] - 0.01, ear[2] + 0.11]
  const at = (n: string, s: 'L' | 'R') => pts[LM[`${n}${s}` as keyof typeof LM]]
  const turn = (i: number, cx: number, cy: number, deg: number) => { // positive leans to the person's left
    const [x, y, z] = pts[i], c = Math.cos(deg * R), n = Math.sin(deg * R)
    pts[i] = [cx + (x - cx) * c + (y - cy) * n, cy - (x - cx) * n + (y - cy) * c, z]
  }
  const own: 'L' | 'R' = id.endsWith('R') ? 'R' : 'L', k = own === 'L' ? 1 : -1
  if (id.startsWith('shoulderRot')) {
    const a = swing(sec, b.er, -b.ir) * R, sh = at('shoulder', own), el: V = [sh[0] + k * 0.28, sh[1], sh[2]]
    set('elbow', own, el); set('wrist', own, [el[0], el[1] + 0.25 * Math.sin(a), el[2] + 0.25 * Math.cos(a)])
  }
  if (id === 'sideBend') { const a = swing(sec, b.bendL, -b.bendR); for (const i of [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16]) turn(i, hipX, hipY, a) }
  if (id === 'neck') { const a = swing(sec, b.neckL, -b.neckR), y = at('shoulder', 'L')[1]; for (const i of [0, 2, 5, 7, 8]) turn(i, hipX, y, a) }
  if (id.startsWith('hipExt')) {
    const a = ramp * b.hipExt * R, h = at('hip', own), go = (l: number): V => [h[0], h[1] - l * Math.cos(a), h[2] - l * Math.sin(a)]
    const an = go(SHIN + THIGH)
    set('knee', own, go(THIGH)); set('ankle', own, an); set('toe', own, [an[0], an[1] - 0.06, an[2] + 0.13]); set('heel', own, [an[0], an[1] - 0.03, an[2] - 0.07])
  }
  if (id === 'fold') {
    // Bend at the hips until hanging arms bring the wrists to the wanted height.
    const wantY = 0.08 + (100 - b.fold) / 100 * (SHIN + THIGH)
    const a = ramp * Math.acos(Math.max(-1, Math.min(1, (wantY + 0.53 - hipY) / TRUNK)))
    for (const i of [0, 2, 5, 7, 8, 11, 12]) { const [x, y, z] = pts[i], dy = y - hipY, dz = z - hipZ; pts[i] = [x, hipY + dy * Math.cos(a) - dz * Math.sin(a), hipZ + dz * Math.cos(a) + dy * Math.sin(a)] }
    for (const s of ['L', 'R'] as const) { const sh = at('shoulder', s); set('elbow', s, [sh[0], sh[1] - 0.28, sh[2]]); set('wrist', s, [sh[0], sh[1] - 0.53, sh[2]]) }
  }
  const rep = moving ? smooth(cyc < 0.45 ? cyc / 0.45 : cyc < 0.6 ? 1 : cyc < 0.9 ? 1 - (cyc - 0.6) / 0.3 : 0) : 0
  const UP = 0.28, FORE = 0.25
  /** Elbow for a shoulder and hand at distance d, on the side given by the unit vector out. */
  const elbowAt = (sh: V, wr: V, out: V): V => { const d = Math.hypot(wr[0] - sh[0], wr[1] - sh[1], wr[2] - sh[2]), a = (UP * UP - FORE * FORE + d * d) / (2 * d), o = Math.sqrt(Math.max(0, UP * UP - a * a)); return sh.map((v, i) => v + (wr[i] - v) * a / d + out[i] * o) as V }
  const reachFor = (deg: number) => Math.sqrt(UP * UP + FORE * FORE - 2 * UP * FORE * Math.cos(deg * R))
  if (id === 'pushup' || id === 'plank') {
    const plank = id === 'plank', D = reachFor(172 - rep * (172 - (b.pushElbow ?? 85)))
    const th = Math.asin(((plank ? 0.31 : 0.03 + D) - 0.12) / 1.34), o = -(moving ? Math.min(1, sec / 1.5) : 0) * (b.sag ?? 2) * R / (1 / 0.5 + 1 / 0.84)
    const on = (x: number, d: number, off: number): V => [x, 0.12 + d * Math.sin(th) + off * Math.cos(th), d * Math.cos(th) - off * Math.sin(th) - 0.72]
    for (const s of ['L', 'R'] as const) {
      const j = s === 'L' ? 1 : -1, sh = on(j * 0.18, 1.34, 0), an = on(j * 0.1, 0, 0)
      set('ankle', s, an); set('knee', s, on(j * 0.1, 0.42, o / 2)); set('hip', s, on(j * 0.1, 0.84, o)); set('shoulder', s, sh)
      set('toe', s, [an[0], 0.02, an[2] + 0.05]); set('heel', s, [an[0], 0.15, an[2] - 0.06])
      const wr: V = plank ? [sh[0], 0.03, sh[2] + FORE] : [sh[0], 0.03, sh[2]]
      set('wrist', s, wr); set('elbow', s, plank ? [sh[0], 0.03, sh[2]] : elbowAt(sh, wr, [0, 0, -1]))
      set('ear', s, on(j * 0.075, 1.51, 0.02)); set('eye', s, on(j * 0.03, 1.57, -0.04))
    }
    pts[LM.nose] = on(0, 1.58, -0.09)
  }
  if (id === 'press') for (const s of ['L', 'R'] as const) {
    const j = s === 'L' ? 1 : -1, sh = at('shoulder', s), D = reachFor(40 + rep * ((b.pressTop ?? 172) - (s === 'R' ? b.pressLag ?? 0 : 0) - 40)), wr: V = [sh[0] + j * 0.03, sh[1] + D, sh[2] + 0.03]
    set('wrist', s, wr); set('elbow', s, elbowAt(sh, wr, [j, 0, 0]))
  }
  if (id === 'curl' || id === 'rdl') {
    const curl = id === 'curl', a = rep * (curl ? -(b.curlSwing ?? 2) : b.rdl ?? 64) * R
    const back = curl ? 0 : 0.36 * Math.sin(a), kneeBend = curl ? 4 : 12 + rep * ((b.rdlKnee ?? 22) - 12)
    const an: V = [0, 0.08, hipZ], span = 2 * SHIN * Math.cos(kneeBend / 2 * R), hy = 0.08 + Math.sqrt(span * span - back * back), hz = hipZ - back
    for (const s of ['L', 'R'] as const) {
      const j = s === 'L' ? 1 : -1, h: V = [j * 0.1, hy, hz], foot: V = [j * 0.1, an[1], an[2]], sh: V = [j * 0.18, hy + TRUNK * Math.cos(a), hz + TRUNK * Math.sin(a)]
      set('hip', s, h); set('ankle', s, foot); set('knee', s, bendKnee(h, foot)); set('toe', s, [foot[0], 0.02, an[2] + 0.15]); set('heel', s, [foot[0], 0.02, an[2] - 0.06]); set('shoulder', s, sh)
      if (curl) {
        const up = (4 + rep * (b.curlDrift ?? 6)) * R, fl = up + (10 + rep * ((b.curlTop ?? 140) - 10)) * R, el: V = [sh[0], sh[1] - UP * Math.cos(up), sh[2] + UP * Math.sin(up)]
        set('elbow', s, el); set('wrist', s, [el[0], el[1] - FORE * Math.cos(fl), el[2] + FORE * Math.sin(fl)])
      } else {
        const q = Math.asin(Math.min(0.9, rep * (b.barOut ?? 0) / 0.53)); set('elbow', s, [sh[0], sh[1] - UP * Math.cos(q), sh[2] + UP * Math.sin(q)]); set('wrist', s, [sh[0], sh[1] - 0.53 * Math.cos(q), sh[2] + 0.53 * Math.sin(q)])
      }
      const n = (l: number, f: number): V => [0, sh[1] + l * Math.cos(a) - f * Math.sin(a), sh[2] + l * Math.sin(a) + f * Math.cos(a)]
      set('ear', s, [j * 0.075, n(0.17, 0.02)[1], n(0.17, 0.02)[2]]); set('eye', s, [j * 0.03, n(0.2, 0.1)[1], n(0.2, 0.1)[2]]); pts[LM.nose] = n(0.16, 0.13)
    }
  }
  let along = 0, heading = 0
  if (id.startsWith('lunge')) {
    const f = own, r: 'L' | 'R' = own === 'L' ? 'R' : 'L', hz = -0.3, far = 0.7
    const reach = (flex: number) => 0.08 + Math.sqrt((2 * SHIN * Math.cos(flex / 2 * R)) ** 2 - hz * hz)
    const hy = reach(18 + down * (b.lunge - 18)), a = (3 + down * (b.lungeLean - 3)) * R
    for (const s of ['L', 'R'] as const) {
      const j = s === 'L' ? 1 : -1, back = s === r, h: V = [j * 0.1, hy, hz], an: V = [j * 0.1, back ? 0.14 : 0.08, back ? -far : 0]
      set('hip', s, h); set('ankle', s, an); set('knee', s, bendKnee(h, an))
      set('toe', s, [an[0], 0.02, an[2] + (back ? 0.1 : 0.15)]); set('heel', s, [an[0], back ? 0.18 : 0.02, an[2] - 0.05])
      const sh: V = [j * 0.18, hy + TRUNK * Math.cos(a), hz + TRUNK * Math.sin(a)]
      set('shoulder', s, sh); set('elbow', s, [sh[0], sh[1] - 0.28, sh[2]]); set('wrist', s, [sh[0], sh[1] - 0.53, sh[2]])
      set('ear', s, [j * 0.075, sh[1] + 0.17, sh[2] + 0.02]); set('eye', s, [j * 0.03, sh[1] + 0.2, sh[2] + 0.1])
    }
    pts[LM.nose] = [0, at('ear', f)[1] - 0.01, at('ear', f)[2] + 0.11]
  }
  if (id.startsWith('slSquat')) {
    const u = sec - 1.5, c = u > 0 ? (u % 3.4) / 3.4 : 0, d = u > 0 ? smooth(c < 0.45 ? c / 0.45 : c < 0.6 ? 1 : c < 0.9 ? 1 - (c - 0.6) / 0.3 : 0) : 0
    const up = sec > 0.3 ? 1 : 0, cx = up * k * 0.08, cy = 0.92 - d * 0.16, oth: 'L' | 'R' = own === 'L' ? 'R' : 'L'
    // The lifted side drops, and the trunk leans over the standing leg.
    for (const s of ['L', 'R'] as const) { const j = s === 'L' ? 1 : -1; set('hip', s, [cx + j * 0.1, cy + (s === own ? 1 : -1) * 0.1 * Math.tan(d * b.slHip * R), 0]) }
    const an: V = [k * 0.1, 0.08, 0]
    set('ankle', own, an); set('knee', own, [an[0] - k * d * b.slKnee / 100 * 0.84, 0.08 + (cy - 0.08) / 2, 0.1]); set('toe', own, [an[0], 0.02, 0.15]); set('heel', own, [an[0], 0.02, -0.06])
    if (up) { const h = at('hip', oth); set('knee', oth, [h[0], h[1] - 0.38, 0.15]); set('ankle', oth, [h[0], h[1] - 0.6, -0.2]); set('toe', oth, [h[0], h[1] - 0.68, -0.15]); set('heel', oth, [h[0], h[1] - 0.6, -0.27]) }
    const dy = cy - hipY
    for (const i of [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16]) { const [x, y, z] = pts[i]; pts[i] = [x + cx, y + dy, z]; turn(i, cx, cy, k * d * b.slSway) }
  }
  if (id === 'armsOut') for (const s of ['L', 'R'] as const) {
    const j = s === 'L' ? 1 : -1, sh = at('shoulder', s), h = at('hip', s), base = Math.atan2(h[0] - sh[0], h[1] - sh[1])
    const a = base - j * (8 + ramp * ((s === 'L' ? b.armL : b.armR) - 8)) * R, go = (l: number): V => [sh[0] + l * Math.sin(a), sh[1] + l * Math.cos(a), sh[2]]
    set('elbow', s, go(0.28)); set('wrist', s, go(0.53))
  }
  if (id === 'handBack') {
    const turnTo = (s: 'L' | 'R', u: number, pct: number) => { const j = s === 'L' ? 1 : -1, w = at('wrist', s), y = hipY + pct / 100 * TRUNK; set('wrist', s, [w[0] + (j * 0.03 - w[0]) * u, w[1] + (y - w[1]) * u, -0.12]); if (u > 0.5) set('elbow', s, [j * 0.27, hipY + 0.2, -0.1]) }
    if (sec > 0 && sec < 7) turnTo('L', smooth(Math.min(1, sec / 3)), b.backL)
    if (sec > 7) turnTo('R', smooth(Math.min(1, (sec - 7) / 3)), b.backR)
    for (const p of pts) { p[0] = -p[0]; p[2] = -p[2] } // seen from behind
  }
  if (id === 'walk') {
    const S = b.step / 100 * (SHIN + THIGH), n = Math.max(0, sec) * b.cadence / 60, travel = 1.25 + n * S, lap = Math.floor(travel / 2.5)
    heading = lap % 2 ? 1 : -1; along = sec > 0 ? travel % 2.5 - 1.25 : 0
    // Feet swing past each other once per step. The right step is shorter by stepDiff percent.
    const c = sec > 0 ? Math.cos(Math.PI * (n + 0.5)) : 0, half = S / 2 * (c < 0 ? 1 - b.stepDiff / 100 : 1) * c
    const hy = sec > 0 ? 0.08 + Math.sqrt((SHIN + THIGH) ** 2 - (S / 2) ** 2) * 0.99 : 0.92, a = (sec > 0 ? b.walkLean : 0) * R
    for (const s of ['L', 'R'] as const) {
      const j = s === 'L' ? 1 : -1, h: V = [j * 0.1, hy, 0], an: V = [j * 0.1, 0.08, j * half]
      set('hip', s, h); set('ankle', s, an); set('knee', s, bendKnee(h, an)); set('toe', s, [an[0], 0.02, an[2] + 0.15]); set('heel', s, [an[0], 0.02, an[2] - 0.06])
      const sh: V = [j * 0.18, hy + TRUNK * Math.cos(a), TRUNK * Math.sin(a)], w = -j * half * 0.6
      set('shoulder', s, sh); set('elbow', s, [sh[0], sh[1] - 0.27, sh[2] + w * 0.4]); set('wrist', s, [sh[0], sh[1] - 0.5, sh[2] + w])
      set('ear', s, [j * 0.075, sh[1] + 0.17, sh[2] + 0.02]); set('eye', s, [j * 0.03, sh[1] + 0.2, sh[2] + 0.1])
    }
    pts[LM.nose] = [0, hy + 0.65, at('ear', 'L')[2] + 0.11]
  }
  if (id.startsWith('ham') || id.startsWith('hipRot')) {
    const drop = hipY - 0.5
    for (const i of [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24]) { const [x, y, z] = pts[i]; pts[i] = [x, y - drop, z] }
    for (const s of ['L', 'R'] as const) {
      const j = s === 'L' ? 1 : -1, mine = s === own, kn: V = [j * 0.12, 0.5, hipZ + THIGH]
      const up = mine && id.startsWith('ham') ? ramp * (b.ham - 90) * R : 0
      const out = mine && id.startsWith('hipRot') ? swing(sec, b.hipIr, -b.hipEr) * R : 0
      const an: V = [kn[0] + j * SHIN * Math.sin(out), kn[1] - SHIN * Math.cos(up) * Math.cos(out), kn[2] + SHIN * Math.sin(up)]
      const foot = (f: number, d: number): V => [an[0], an[1] + f * Math.sin(up) - d * Math.cos(up), an[2] + f * Math.cos(up) + d * Math.sin(up)]
      set('knee', s, kn); set('ankle', s, an); set('toe', s, foot(0.15, 0.06)); set('heel', s, foot(-0.06, 0.06))
    }
  }
  // Points the figures do not draw still need to sit somewhere on the body.
  for (let i = 1; i < 11; i++) if (![2, 5, 7, 8].includes(i)) pts[i] = [...pts[LM.nose]]
  for (let i = 17; i < 23; i++) pts[i] = [...pts[i % 2 ? LM.wristL : LM.wristR]] as V

  const side = !isFrontView(id)
  const near = heading ? (heading > 0 ? 'R' : 'L') : id.endsWith('R') ? 'R' : 'L'
  const scale = h * 0.45, floor = h * 0.93
  const seed = (i: number) => { const x = Math.sin((sec + 10) * 997 + i * 131.7) * 43758.5; return (x - Math.floor(x) - 0.5) * 2 * noise }
  return {
    t: sec * 1000, w, h, world: pts,
    pts: pts.map((p, i): Pt => ({
      x: w / 2 + (side ? (near === 'L' ? -1 : 1) * (p[2] + along) : p[0]) * scale + seed(i),
      y: floor - p[1] * scale + seed(i + 50),
      v: side && i > 10 && (i % 2 ? 'L' : 'R') !== near ? 0.55 : 0.97,
    })),
  }
}
