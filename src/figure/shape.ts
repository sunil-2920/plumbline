/**
 * The demonstration person: a smooth body built from simple solids, meshed once, then bent by its bones.
 * Units are metres. x is the person's left, y up, z forward, the same as in sim/body.ts.
 */
export type V = [number, number, number]
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V): V => { const l = Math.hypot(...a) || 1; return mul(a, 1 / l) }

const rad = Math.PI / 180
/** Resting directions of the left arm and leg. Held away from the body so they do not melt into it. */
export const ARM: V = [Math.sin(42 * rad), -Math.cos(42 * rad), 0], LEG: V = [Math.sin(6 * rad), -Math.cos(6 * rad), 0]
const SH: V = [0.18, 1.42, 0], HIP: V = [0.1, 0.92, 0]
export const REST = {
  shoulder: SH, elbow: add(SH, mul(ARM, 0.28)), wrist: add(SH, mul(ARM, 0.53)),
  hip: HIP, knee: add(HIP, mul(LEG, 0.42)), ankle: add(HIP, mul(LEG, 0.84)), toe: add(add(HIP, mul(LEG, 0.84)), [0, -0.06, 0.15]) as V,
}
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }
const egg = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.hypot(a, b, c), g = Math.hypot(a / rx, b / ry, c / rz)
  return g < 1e-6 ? -Math.min(rx, ry, rz) : k * (k - 1) / g
}
/** A limb from a to b whose thickness follows the given radii. */
const limb = (p: V, a: V, b: V, r: number[]) => {
  const d = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(p, a), d) / dot(d, d))), u = t * (r.length - 1), i = Math.min(r.length - 2, Math.floor(u)), f = u - i
  const r1 = r[i], r2 = r[i + 1], r0 = r[i - 1] ?? r1, r3 = r[i + 2] ?? r2 // a smooth curve through the radii
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) - (r1 + 0.5 * f * (r2 - r0 + f * (2 * r0 - 5 * r1 + 4 * r2 - r3 + f * (3 * (r1 - r2) + r3 - r0))))
}

function torso([x, y, z]: V) {
  let d = egg(x, y, z, 0, 0.965, 0, 0.158, 0.105, 0.108)
  d = smin(d, egg(x, y, z, 0, 1.1, 0.006, 0.128, 0.15, 0.092), 0.07)
  d = smin(d, egg(x, y, z, 0, 1.275, -0.004, 0.153, 0.17, 0.112), 0.07)
  d = smin(d, limb([x, y, z], [0, 1.44, -0.02], [0.155, 1.408, -0.01], [0.055, 0.05, 0.047]), 0.07)
  d = smin(d, egg(x, y, z, 0.07, 1.325, 0.064, 0.08, 0.06, 0.036), 0.06)
  d = smin(d, egg(x, y, z, 0.085, 1.3, -0.072, 0.07, 0.1, 0.04), 0.05)
  d = smin(d, limb([x, y, z], [0, 1.41, -0.018], [0, 1.57, 0.008], [0.062, 0.05, 0.052]), 0.05)
  return d
}
function head([x, y, z]: V) {
  let d = egg(x, y, z, 0, 1.645, 0.006, 0.075, 0.095, 0.094)
  d = smin(d, egg(x, y, z, 0, 1.662, -0.012, 0.082, 0.092, 0.097), 0.012) // hair
  d = smin(d, egg(x, y, z, 0, 1.572, 0.04, 0.05, 0.055, 0.056), 0.05)
  d = smin(d, limb([x, y, z], [0, 1.625, 0.094], [0, 1.594, 0.112], [0.008, 0.013]), 0.022)
  return smin(d, egg(x, y, z, 0.076, 1.61, -0.002, 0.012, 0.03, 0.019), 0.012)
}
const glute = ([x, y, z]: V) => egg(x, y, z, 0.075, 0.905, -0.058, 0.083, 0.088, 0.075)
function leg(p: V) {
  let d = limb(p, HIP, REST.knee, [0.083, 0.084, 0.069, 0.053])
  const k = REST.knee, a = REST.ankle
  d = smin(d, egg(p[0], p[1], p[2], k[0], k[1] + 0.002, 0.012, 0.045, 0.05, 0.046), 0.03)
  d = smin(d, limb(p, k, a, [0.05, 0.051, 0.043, 0.033]), 0.03)
  d = smin(d, egg(p[0], p[1], p[2], k[0] + 0.014, k[1] - 0.115, -0.022, 0.044, 0.095, 0.042), 0.035)
  d = smin(d, limb(p, [a[0], 0.036, -0.038], [a[0] + 0.004, 0.034, 0.09], [0.034, 0.033, 0.036]), 0.035)
  return smin(d, limb(p, [a[0] + 0.004, 0.032, 0.09], [a[0], 0.024, 0.15], [0.035, 0.024]), 0.03)
}
/** A point as distance down the arm, forward, and out from it. */
const armFrame = (p: V): V => { const q = sub(p, SH); return [dot(q, ARM), q[2], q[0] * -ARM[1] + q[1] * ARM[0]] }
function arm(p: V) {
  const [u, v, w] = armFrame(p), q: V = [u, v, w]
  let d = egg(u, v, w, 0.045, 0, -0.004, 0.085, 0.052, 0.046)
  d = smin(d, limb(q, [0.02, 0, 0], [0.28, 0, 0], [0.045, 0.047, 0.044, 0.037]), 0.03)
  d = smin(d, egg(u, v, w, 0.15, 0.014, 0, 0.075, 0.036, 0.036), 0.025)
  d = smin(d, limb(q, [0.28, 0, 0], [0.53, 0, 0], [0.037, 0.041, 0.033, 0.025]), 0.02)
  d = smin(d, egg(u, v, w, 0.58, 0.002, 0, 0.052, 0.038, 0.021), 0.025)
  d = smin(d, egg(u, v, w, 0.635, 0.002, -0.008, 0.045, 0.034, 0.017), 0.015)
  return smin(d, limb(q, [0.55, 0.025, -0.002], [0.6, 0.05, -0.012], [0.014, 0.011]), 0.014)
}
/** Distance to the skin. The body is symmetric, so one half describes both. */
export function skin(p: V) {
  const q: V = [Math.abs(p[0]), p[1], p[2]]
  let d = smin(torso(q), glute(q), 0.05)
  d = smin(d, leg(q), 0.045)
  if (q[0] > 0.08) d = smin(d, arm(q), 0.03)
  return q[1] > 1.45 ? smin(d, head(q), 0.03) : d
}

export const BONES = ['pelvis', 'chest', 'head', 'upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'] as const
/** How much each bone moves the skin at a resting point. */
export function weights(p: V): number[] {
  const w = new Array<number>(15).fill(0), s = p[0] >= 0 ? 0 : 1, q: V = [Math.abs(p[0]), p[1], p[2]]
  const t = torso(q), a = q[0] > 0.1 ? step(-0.03, 0.035, t - arm(q)) : 0, l = q[1] < 1.02 ? step(-0.045, 0.045, Math.min(t, glute(q) + 0.012) - leg(q)) : 0
  const u = armFrame(q)[0], v = dot(sub(q, HIP), LEG), fo = step(0.245, 0.315, u), ha = step(0.515, 0.55, u), sh = step(0.375, 0.465, v), ft = step(0.8, 0.86, v - Math.max(0, -q[2]) * 0.3)
  const body = (1 - a) * (1 - l), hd = step(1.46, 1.56, q[1]), ch = step(1.0, 1.24, q[1])
  w[0] = body * (1 - ch); w[1] = body * ch * (1 - hd); w[2] = body * hd
  w[3 + s] = a * (1 - fo); w[5 + s] = a * fo * (1 - ha); w[7 + s] = a * fo * ha
  w[9 + s] = (1 - a) * l * (1 - sh); w[11 + s] = (1 - a) * l * sh * (1 - ft); w[13 + s] = (1 - a) * l * sh * ft
  return w
}

export type Muscle = 'quads' | 'hams' | 'glutes' | 'calves' | 'chest' | 'delts' | 'triceps' | 'biceps' | 'abs' | 'back' | 'sides' | 'neck' | 'hipFront'
/** 0..1: how much a resting point belongs to a muscle. */
export function muscle(m: Muscle, p: V, n: V, /** How much of this point is arm, when that is known. */ arms?: number): number {
  const x = Math.abs(p[0]), q: V = [x, p[1], p[2]], v = dot(sub(q, HIP), LEG), u = armFrame(q)[0], isArm = arms ?? step(0.17, 0.2, x) * step(0.0, 0.03, u), limbs = 1 - isArm
  const band = (a: number, b: number, y: number, e = 0.03) => step(a - e, a + e, y) * (1 - step(b - e, b + e, y)), front = step(-0.1, 0.45, n[2]), rear = step(-0.1, 0.45, -n[2])
  switch (m) {
    case 'quads': return limbs * band(0.09, 0.37, v) * front
    case 'hams': return limbs * band(0.13, 0.37, v) * rear
    case 'glutes': return limbs * band(0.83, 0.98, p[1]) * step(0.0, 0.5, -n[2])
    case 'calves': return limbs * band(0.45, 0.66, v) * rear
    case 'chest': return step(0.1, 0.6, n[2]) * (1 - step(0.6, 1.15, Math.hypot((x - 0.08) / 0.095, (p[1] - 1.315) / 0.075)))
    case 'delts': return step(0.13, 0.17, x) * band(-0.03, 0.1, u)
    case 'triceps': return isArm * band(0.1, 0.24, u) * rear
    case 'biceps': return isArm * band(0.09, 0.23, u) * front
    case 'abs': return limbs * band(1.0, 1.2, p[1]) * step(0.35, 0.8, n[2])
    case 'back': return band(1.18, 1.39, p[1]) * step(0.2, 0.7, -n[2]) * (1 - step(0.15, 0.19, x))
    case 'sides': return limbs * band(1.0, 1.28, p[1]) * step(0.45, 0.85, Math.abs(n[0]))
    case 'neck': return band(1.44, arms === undefined ? 1.54 : 1.57, p[1], 0.02) * step(0.2, 0.6, Math.abs(n[0])) * (1 - step(0.09, 0.13, x)) * step(-0.1, -0.08, p[2])
    case 'hipFront': return limbs * band(0.8, 0.97, p[1]) * step(0.2, 0.7, n[2]) * step(0.02, 0.05, x)
  }
}

export interface Mesh { pos: Float32Array; nor: Float32Array; shade: Float32Array; bone: Float32Array; weight: Float32Array; index: Uint16Array }
/** Surface nets: one vertex per grid cell the skin passes through. */
export function buildBody(h = 0.0125): Mesh {
  const lo: V = [-0.68, -0.045, -0.19], nx = Math.ceil(1.36 / h) + 1, ny = Math.ceil(1.85 / h) + 1, nz = Math.ceil(0.4 / h) + 1, B = 6
  const g = new Float32Array(nx * ny * nz).fill(1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), P = (i: number, j: number, k: number): V => [lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]
  // Blocks far from the skin are skipped, which makes this quick enough to run on a phone.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = skin(P(i + B / 2, j + B / 2, k + B / 2)), far = Math.abs(c) > h * B * 2.2
    for (let c3 = k; c3 < Math.min(nz, k + B); c3++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) g[at(a, b, c3)] = far ? c : skin(P(a, b, c3))
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], nor: number[] = [], shade: number[] = [], bone: number[] = [], weight: number[] = [], index: number[] = []
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0, n = 0; const s: V = [0, 0, 0], v: number[] = []
    for (let c = 0; c < 8; c++) { const d = g[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(d); if (d < 0) mask |= 1 << c }
    if (!mask || mask === 255) continue
    for (let c = 0; c < 8; c++) for (const e of [1, 2, 4]) if (!(c & e) && (v[c] < 0) !== (v[c | e] < 0)) { const t = v[c] / (v[c] - v[c | e]); n++; s[0] += (c & 1) + (e === 1 ? t : 0); s[1] += (c >> 1 & 1) + (e === 2 ? t : 0); s[2] += (c >> 2) + (e === 4 ? t : 0) }
    let p = add(P(i, j, k), mul(s, h / n))
    const E = 0.004, grad = (o: V): V => norm([skin([o[0] + E, o[1], o[2]]) - skin([o[0] - E, o[1], o[2]]), skin([o[0], o[1] + E, o[2]]) - skin([o[0], o[1] - E, o[2]]), skin([o[0], o[1], o[2] + E]) - skin([o[0], o[1], o[2] - E])])
    const m = grad(p); p = sub(p, mul(m, Math.max(-h, Math.min(h, skin(p)))))
    cell[at(i, j, k)] = pos.length / 3
    pos.push(...p); nor.push(...m)
    shade.push(Math.min(1, Math.max(0.35, 0.45 + 0.55 * skin(add(p, mul(m, 0.05))) / 0.05)))
    const w = weights(p).map((x, b) => [x, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = w.reduce((a, x) => a + x[0], 0) || 1
    for (const [x, b] of w) { weight.push(x / sum); bone.push(b) }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = g[at(i, j, k)] < 0
    const quad = (o: number, a: number, b: number, c: number, d: number) => { if ((g[o] < 0) === inside) return; const q = [cell[a], cell[b], cell[c], cell[d]]; if (q.some(x => x < 0)) return; if (inside) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[0], q[2], q[1], q[0], q[3], q[2]) }
    quad(at(i + 1, j, k), at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k))
    quad(at(i, j + 1, k), at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1))
    quad(at(i, j, k + 1), at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k))
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), shade: new Float32Array(shade), bone: new Float32Array(bone), weight: new Float32Array(weight), index: new Uint16Array(index) }
}
