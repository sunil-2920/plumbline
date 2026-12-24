import { LM } from '../pose/types'
import { PALM, SPINE, TIP } from './demos'
import { ARM, REST, add, cross, dot, mul, norm, sub, type V } from './shape'

type M3 = [V, V, V] // rows
const apply = (m: M3, v: V): V => [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
const times = (a: M3, b: M3): M3 => { const c = (i: number): V => [b[0][i], b[1][i], b[2][i]], [x, y, z] = [c(0), c(1), c(2)]; return a.map(r => [dot(r, x), dot(r, y), dot(r, z)] as V) as M3 }
const columns = (x: V, y: V, z: V): M3 => [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]
/** The smallest turn that takes direction a to direction b. */
function turn(a: V, b: V): M3 {
  const v = cross(a, b), c = Math.max(-0.9999, dot(a, b)), k = 1 / (1 + c)
  return [[c + k * v[0] * v[0], k * v[0] * v[1] - v[2], k * v[0] * v[2] + v[1]], [k * v[0] * v[1] + v[2], c + k * v[1] * v[1], k * v[1] * v[2] - v[0]], [k * v[0] * v[2] - v[1], k * v[1] * v[2] + v[0], c + k * v[2] * v[2]]]
}
const mirror = (v: V, s: number): V => [v[0] * s, v[1], v[2]]

/** One 4x4 matrix per bone, column by column, for a body given as 33 points. Hand-made poses may add a bend in the back and hand directions. */
export function boneMatrices(w: V[]): Float32Array {
  const out = new Float32Array(15 * 16), P = (n: string, s: 'L' | 'R') => w[LM[`${n}${s}` as keyof typeof LM]], mid = (a: V, b: V) => mul(add(a, b), 0.5)
  const about = (n: V, a: number): M3 => { const c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [[c + n[0] * n[0] * k, n[0] * n[1] * k - n[2] * s, n[0] * n[2] * k + n[1] * s], [n[1] * n[0] * k + n[2] * s, c + n[1] * n[1] * k, n[1] * n[2] * k - n[0] * s], [n[2] * n[0] * k - n[1] * s, n[2] * n[1] * k + n[0] * s, c + n[2] * n[2] * k]] }
  const put = (i: number, r: M3, from: V, to: V) => { const t = sub(to, apply(r, from)); for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) out[i * 16 + c * 4 + q] = r[q][c]; out.set([...t, 1], i * 16 + 12) }
  const hip = mid(P('hip', 'L'), P('hip', 'R')), sh = mid(P('shoulder', 'L'), P('shoulder', 'R')), ear = mid(P('ear', 'L'), P('ear', 'R')), low = norm(sub(w[SPINE] ?? sh, hip)), up = norm(sub(sh, w[SPINE] ?? hip))
  // Bending forward happens at the hips, bending sideways happens in the spine.
  const px = norm(sub(P('hip', 'L'), P('hip', 'R'))), pz = norm(cross(px, low)), pelvis = columns(px, cross(pz, px), pz)
  const cz = norm(cross(norm(sub(P('shoulder', 'L'), P('shoulder', 'R'))), up)), chest = columns(cross(up, cz), up, cz)
  const hx = norm(sub(P('ear', 'L'), P('ear', 'R'))), hy = norm(cross(sub(w[LM.nose], ear), hx)), skull = columns(hx, hy, cross(hx, hy))
  put(0, pelvis, [0, 0.92, 0], hip); put(1, chest, [0, 1.42, 0], sh); put(2, skull, [0, 1.59, 0], ear)
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 0 : 1, j = k ? -1 : 1
    const bone = (i: number, parent: M3, rest: V, restTo: V, a: V, b: V, stretch = true): M3 => {
      const d0 = norm(sub(restTo, rest)), r = times(turn(apply(parent, d0), norm(sub(b, a))), parent)
      const q = stretch ? Math.min(1.25, Math.max(0.8, Math.hypot(...sub(b, a)) / Math.hypot(...sub(restTo, rest)))) - 1 : 0
      put(i, times(r, [0, 1, 2].map(m => [0, 1, 2].map(n => (m === n ? 1 : 0) + q * d0[m] * d0[n]) as V) as M3), rest, a)
      return r
    }
    const R = (n: keyof typeof REST) => mirror(REST[n], j)
    const upper = bone(3 + k, chest, R('shoulder'), R('elbow'), P('shoulder', s), P('elbow', s))
    const fore = bone(5 + k, upper, R('elbow'), R('wrist'), P('elbow', s), P('wrist', s))
    // A hand on the floor lies flat and points ahead. Otherwise it carries on from the forearm.
    const wr = P('wrist', s), along = norm(sub(wr, P('elbow', s))), tip = w[TIP + k], flat = wr[1] < 0.06 && along[1] < -0.4
    if (tip || flat) {
      const h: V = tip ? norm(sub(tip, wr)) : [0, 0, 1], t: V = tip ? norm(mul(cross(sub(w[PALM + k], wr), h), j)) : [-j, 0, 0], h0 = mirror(ARM, j), t0: V = [0, 0, 1]
      const rest = columns(h0, t0, cross(h0, t0)), from: M3 = [0, 1, 2].map(c => [rest[0][c], rest[1][c], rest[2][c]] as V) as M3
      // A forearm turns along with its hand, half as far.
      const was = apply(fore, t0), flatOn = (v: V) => norm(sub(v, mul(along, dot(v, along)))), p = flatOn(was), q = flatOn(t), a = Math.atan2(dot(along, cross(p, q)), dot(p, q)), half = a * 0.5 * Math.min(1, (Math.PI - Math.abs(a)) / 0.7)
      bone(5 + k, times(about(along, half), fore), R('elbow'), R('wrist'), P('elbow', s), wr)
      put(7 + k, times(columns(h, t, cross(h, t)), from), R('wrist'), tip ? wr : add(wr, [0, -0.008, -0.01]))
    }
    else put(7 + k, fore, R('wrist'), wr)
    const thigh = bone(9 + k, pelvis, R('hip'), R('knee'), P('hip', s), P('knee', s))
    const shin = bone(11 + k, thigh, R('knee'), R('ankle'), P('knee', s), P('ankle', s))
    bone(13 + k, shin, R('ankle'), R('toe'), P('ankle', s), P('toe', s), false)
  }
  return out
}
