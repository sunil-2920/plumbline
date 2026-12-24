import { boneMatrices } from './pose'
import { LM } from '../pose/types'
import { add, buildBody, cross, dot, mul, muscle, norm, sub, type V } from './shape'
import type { Box, Scene, Strap } from './scene'

const VS = `precision highp float;
attribute vec3 aP, aN; attribute float aS, aM; attribute vec4 aB, aW;
uniform mat4 uB[15]; uniform mat4 uVP; uniform float uFlat; uniform vec3 uL;
varying vec3 vP, vN, vW; varying float vS, vM;
mat4 bone(float i) { return uB[int(i + 0.5)]; }
void main() {
  mat4 m = bone(aB.x) * aW.x + bone(aB.y) * aW.y + bone(aB.z) * aW.z + bone(aB.w) * aW.w;
  vec4 p = m * vec4(aP, 1.0); vP = aP; vN = mat3(m[0].xyz, m[1].xyz, m[2].xyz) * aN; vS = aS; vM = aM;
  if (uFlat > 0.5) { float y = max(p.y, 0.0); p.xz -= uL.xz / uL.y * y; p.y = 0.0; }
  vW = p.xyz; gl_Position = uVP * p;
}`
const FS = `precision highp float;
varying vec3 vP, vN, vW; varying float vS, vM;
uniform vec3 uL, uEye, uColor, uHot; uniform float uFlat, uProp, uAlpha;
float edge(float a, float x) { return smoothstep(a - 0.0025, a + 0.0025, x); }
void main() {
  if (uFlat > 0.5) { gl_FragColor = vec4(0.05, 0.14, 0.17, 1.0) * 0.17; return; }
  vec3 n = normalize(vN), e = normalize(uEye - vW); float x = abs(vP.x);
  vec3 c = uColor; float gloss = 0.08;
  if (uProp < 0.5) {
    float u = (x - 0.18) * 0.669 - (vP.y - 1.42) * 0.743;
    float isArm = step(0.17 + 0.35 * max(1.3 - vP.y, 0.0), x) * step(0.0, u);
    vec3 skin = vec3(0.80, 0.58, 0.45), shirt = vec3(0.90, 0.92, 0.91), shorts = vec3(0.17, 0.30, 0.34), hair = vec3(0.17, 0.11, 0.09);
    c = skin;
    float collar = edge(1.395, vP.y) * (1.0 - edge(0.083, length(vec2(x, vP.z + 0.01))));
    collar = max(collar, edge(1.5, vP.y));
    c = mix(c, shirt, edge(0.985, vP.y) * (1.0 - collar) * (1.0 - isArm * edge(0.115, u)));
    c = mix(c, shorts, (1.0 - edge(0.985, vP.y)) * edge(0.655, vP.y) * (1.0 - isArm));
    c = mix(c, vec3(0.93, 0.94, 0.93), (1.0 - edge(0.074, vP.y)) * (1.0 - isArm));
    c = mix(c, vec3(0.13, 0.22, 0.26), (1.0 - edge(0.014, vP.y)) * (1.0 - isArm));
    if (vP.y > 1.5) {
      float ear = step(0.073, x) * step(vP.y, 1.645) * step(-0.024, vP.z);
      c = mix(c, hair, edge(1.632 + 0.62 * vP.z, vP.y) * (1.0 - ear));
      float front = step(0.05, vP.z);
      c = mix(c, vec3(0.12, 0.09, 0.09), front * (1.0 - smoothstep(0.0065, 0.0095, length(vec2(x - 0.029, (vP.y - 1.636) * 0.85)))));
      c = mix(c, hair, front * 0.8 * (1.0 - smoothstep(0.0025, 0.005, abs(vP.y - 1.657 + 0.12 * abs(x - 0.03)))) * step(0.016, x) * step(x, 0.044));
      c = mix(c, vec3(0.62, 0.34, 0.29), front * 0.75 * (1.0 - smoothstep(0.0025, 0.0055, abs(vP.y - 1.566 - 3.0 * x * x))) * step(x, 0.021));
    }
    c = mix(c, uHot, vM * 0.9);
  }
  float key = max(dot(n, uL), 0.0), sky = 0.5 + 0.5 * n.y, rim = pow(1.0 - max(dot(n, e), 0.0), 3.0);
  float spec = pow(max(dot(n, normalize(uL + e)), 0.0), 32.0) * gloss;
  vec3 light = vec3(1.0, 0.97, 0.92) * key * 0.72 + mix(vec3(0.34, 0.33, 0.33), vec3(0.56, 0.62, 0.66), sky) * vS;
  gl_FragColor = vec4((c * light + spec + rim * vec3(0.22, 0.25, 0.27)) * uAlpha, uAlpha);
}`
type M4 = Float32Array
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
const place = (at: V, s: V): M4 => new Float32Array([s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, ...at, 1])

/** A box laid along a strap, with its wide side as near upright as it can be. */
const strip = ({ a, b, wide }: Strap): M4 => { const d = sub(b, a), n = norm(d), z = norm(cross(n, Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), y = cross(z, n); return new Float32Array([...d, 0, ...mul(y, wide), 0, ...mul(z, 0.012), 0, ...mul(add(a, b), 0.5), 1]) }

interface Buffers { list: [string, WebGLBuffer, number][]; index: WebGLBuffer; count: number }
interface GLState { gl: WebGLRenderingContext; canvas: HTMLCanvasElement; loc: (n: string) => WebGLUniformLocation | null; attr: (n: string) => number; body: Buffers; pos: Float32Array; nor: Float32Array; box: Buffers; rod: Buffers; masks: Map<string, WebGLBuffer>; none: WebGLBuffer; lost: boolean }
let shared: GLState | null | undefined

/** One WebGL picture serves every figure on the page: browsers allow only a few at a time. */
function start(): GLState | null {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true })
  if (!gl) return null
  const prog = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null } gl.attachShader(prog, s) }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null }
  gl.useProgram(prog)
  const buf = (d: Float32Array | Uint16Array, t: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b }
  const solid = (pos: number[], nor: number[], idx: number[]): Buffers => { const n = pos.length / 3, w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1; return { list: [['aP', buf(new Float32Array(pos)), 3], ['aN', buf(new Float32Array(nor)), 3], ['aS', buf(new Float32Array(n).fill(1)), 1], ['aB', buf(new Float32Array(n * 4)), 4], ['aW', buf(w), 4]], index: buf(new Uint16Array(idx), gl.ELEMENT_ARRAY_BUFFER), count: idx.length } }
  const bp: number[] = [], bn: number[] = [], bi: number[] = []
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const o = bp.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s / 2; p[(a + 1) % 3] = u / 2; p[(a + 2) % 3] = v / 2; n[a] = s; bp.push(...p); bn.push(...n) } bi.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(q => q + o)) }
  // A dumbbell lying along x: outline radii turned around the axis.
  const rp: number[] = [], rn: number[] = [], ri: number[] = [], prof = [[-0.12, 0], [-0.12, 0.042], [-0.112, 0.048], [-0.062, 0.048], [-0.056, 0.04], [-0.056, 0.014], [0.056, 0.014], [0.056, 0.04], [0.062, 0.048], [0.112, 0.048], [0.12, 0.042], [0.12, 0]], N = 20
  prof.slice(1).forEach((q, i) => { const p = prof[i], n = norm([p[1] - q[1], q[0] - p[0], 0]); for (let k = 0; k < N; k++) { const o = rp.length / 3; for (const [r, m] of [[p, k], [q, k], [q, k + 1], [p, k + 1]] as [number[], number][]) { const a = m / N * Math.PI * 2; rp.push(r[0], r[1] * Math.cos(a), r[1] * Math.sin(a)); rn.push(n[0], n[1] * Math.cos(a), n[1] * Math.sin(a)) } ri.push(o, o + 1, o + 2, o, o + 2, o + 3) } })
  const m = buildBody(), locs = new Map<string, WebGLUniformLocation | null>(), attrs = new Map<string, number>()
  const st: GLState = {
    gl, canvas, lost: false, pos: m.pos, nor: m.nor, masks: new Map(), none: buf(new Float32Array(Math.max(m.pos.length / 3, rp.length))),
    loc: n => { if (!locs.has(n)) locs.set(n, gl.getUniformLocation(prog, n)); return locs.get(n)! }, attr: n => { if (!attrs.has(n)) attrs.set(n, gl.getAttribLocation(prog, n)); return attrs.get(n)! },
    body: { list: [['aP', buf(m.pos), 3], ['aN', buf(m.nor), 3], ['aS', buf(m.shade), 1], ['aB', buf(m.bone), 4], ['aW', buf(m.weight), 4]], index: buf(m.index, gl.ELEMENT_ARRAY_BUFFER), count: m.index.length }, box: solid(bp, bn, bi), rod: solid(rp, rn, ri),
  }
  canvas.addEventListener('webglcontextlost', () => { st.lost = true; shared = undefined })
  return st
}
/** False where the browser cannot draw in 3D. */
export function ready() { if (shared === undefined) { try { shared = start() } catch (e) { console.error(e); shared = null } } return !!shared }

function mask(st: GLState, muscles: Scene['muscles']) {
  const key = muscles.map(m => m.join()).join(';'), had = st.masks.get(key)
  if (had) return had
  const n = st.pos.length / 3, d = new Float32Array(n)
  for (let i = 0; i < n; i++) { const p = [...st.pos.slice(i * 3, i * 3 + 3)] as V, q = [...st.nor.slice(i * 3, i * 3 + 3)] as V; for (const [m, s] of muscles) if (s === 'both' || (s === 'L') === p[0] > 0) d[i] = Math.max(d[i], muscle(m, p, q)) }
  const b = st.gl.createBuffer()!; st.gl.bindBuffer(st.gl.ARRAY_BUFFER, b); st.gl.bufferData(st.gl.ARRAY_BUFFER, d, st.gl.STATIC_DRAW); st.masks.set(key, b)
  return b
}

export interface View { center: V; dist: number }
const FOV = 0.21 // half the picture's height at distance 1
const looking = (yaw: number, pitch: number): V => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]
const axes = (yaw: number, pitch: number) => { const z = looking(yaw, pitch), x = norm(cross([0, 1, 0], z)); return { x, y: cross(z, x), z } }
/** A camera distance that keeps the whole movement in the picture, from any angle the figure sways through. */
export function fit(scene: Scene, yaw: number, pitch: number): View {
  const pts: V[] = [], lo: V = [9, 9, 9], hi: V = [-9, -9, -9]
  for (let i = 0; i < 16; i++) for (const [k, p] of scene.world((scene.loop || 1) * i / 16).entries()) if ((k === 0 || k > 6) && k < (scene.upper ? 25 : 33)) for (const y of k < 11 ? [0.15, -0.05] : [0]) pts.push([p[0], p[1] + y, p[2]])
  for (let i = 0; i < 16; i++) { const w = scene.world((scene.loop || 1) * i / 16); for (const s of ['L', 'R'] as const) { const a = w[LM[`wrist${s}`]]; pts.push(add(a, mul(norm(sub(a, w[LM[`elbow${s}`]])), 0.16))) } }
  if (!scene.upper) for (const b of scene.props(scene.world(scene.still))) if (!b.soft) for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) pts.push([b.at[0] + x * b.size[0], 0, b.at[2] + z * b.size[2]])
  for (const p of pts) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]) }
  const center = mul(add(lo, hi), 0.5); let dist = 0
  for (const d of [-0.3, 0, 0.3]) { const c = axes(yaw + d, pitch); for (const p of pts) { const q = sub(p, center); dist = Math.max(dist, (Math.max(Math.abs(dot(q, c.x)), Math.abs(dot(q, c.y))) + 0.06) / FOV + dot(q, c.z)) } }
  return { center, dist }
}

/** Draws one moment of a scene into a 2D canvas. */
export function render(ctx: CanvasRenderingContext2D, scene: Scene, sec: number, view: View, yaw: number, pitch: number, wrong: boolean) {
  if (!ready()) return
  const st = shared!, { gl, canvas } = st, S = ctx.canvas.width, L = norm(add(looking(yaw + 0.75, 0.95), [0, 0.6, 0]))
  if (canvas.width !== S) canvas.width = canvas.height = S
  const c = axes(yaw, pitch), eye = add(view.center, mul(c.z, view.dist)), f = 1 / FOV, near = 0.5, far = 30, A = (far + near) / (near - far), B = 2 * far * near / (near - far)
  const row = (a: V, k: number) => [a[0] * k, a[1] * k, a[2] * k, -dot(a, eye) * k], X = row(c.x, f), Y = row(c.y, f), Z = row(c.z, 1)
  const vp = new Float32Array(16)
  for (let i = 0; i < 4; i++) { vp[i * 4] = X[i]; vp[i * 4 + 1] = Y[i]; vp[i * 4 + 2] = Z[i] * A + (i === 3 ? B : 0); vp[i * 4 + 3] = -Z[i] }
  const w = scene.world(sec), bones = boneMatrices(w)
  gl.viewport(0, 0, S, S); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST)
  gl.uniformMatrix4fv(st.loc('uVP'), false, vp); gl.uniform3fv(st.loc('uL'), L); gl.uniform3fv(st.loc('uEye'), eye); gl.uniform3fv(st.loc('uHot'), wrong ? [0.80, 0.14, 0.12] : [0.95, 0.40, 0.14])
  const draw = (b: Buffers, m: Float32Array, color: V | null, alpha = 1, flat = false) => {
    gl.uniformMatrix4fv(st.loc('uB[0]'), false, m); gl.uniform1f(st.loc('uProp'), color ? 1 : 0); gl.uniform3fv(st.loc('uColor'), color ?? [1, 1, 1]); gl.uniform1f(st.loc('uAlpha'), alpha); gl.uniform1f(st.loc('uFlat'), flat ? 1 : 0)
    for (const [n, buffer, size] of [...b.list, ['aM', color ? st.none : mask(st, scene.muscles), 1] as [string, WebGLBuffer, number]]) { const a = st.attr(n); if (a < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 0, 0) }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.index); gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0)
  }
  const one = (m: M4) => { const all = new Float32Array(15 * 16); for (let i = 0; i < 15; i++) all.set(i ? ID : m, i * 16); return all }
  const boxes: Box[] = scene.props(w), bells = scene.weights ? (['L', 'R'] as const).map(s => { const a = w[LM[`wrist${s}`]], e = w[LM[`elbow${s}`]]; return add(a, mul(norm(sub(a, e)), 0.075)) }) : []
  // Shadows first, each pixel once, on a floor that is otherwise see-through.
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR)
  draw(st.body, bones, null, 1, true)
  for (const b of boxes) if (!b.soft) draw(st.box, one(place(b.at, b.size)), [1, 1, 1], 1, true)
  for (const b of bells) draw(st.rod, one(place(b, [1, 1, 1])), [1, 1, 1], 1, true)
  gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST)
  for (const b of boxes) if (b.soft) { gl.depthMask(false); draw(st.box, one(place(b.at, b.size)), [1.1, 1.12, 1.12], 0.3); gl.depthMask(true) }
  for (const b of boxes) if (!b.soft) draw(st.box, one(place(b.at, b.size)), [0.74, 0.79, 0.8])
  for (const b of bells) draw(st.rod, one(place(b, [1, 1, 1])), [0.2, 0.25, 0.28])
  for (const s of scene.straps?.(w) ?? []) draw(st.box, one(strip(s)), s.color)
  draw(st.body, bones, null)
  ctx.clearRect(0, 0, S, S); ctx.drawImage(canvas, 0, 0)

  // The dotted path the moving part should follow, with a marker where it is now.
  const to2 = (p: V): [number, number] => { const q = sub(p, eye), d = -dot(q, c.z); return [S / 2 + dot(q, c.x) * f / d * S / 2, S / 2 - dot(q, c.y) * f / d * S / 2] }
  const [a, b] = scene.effort, color = wrong ? '#b3261e' : '#e4541a'
  for (const joint of scene.path) {
    ctx.fillStyle = color; ctx.globalAlpha = 0.55
    for (let i = 0; i <= 14; i++) { const [x, y] = to2(joint(scene.world(a + (b - a) * i / 14))); ctx.beginPath(); ctx.arc(x, y, S * 0.0045, 0, 7); ctx.fill() }
    const [x, y] = to2(joint(w)); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, S * 0.014, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = S * 0.005; ctx.stroke()
  }
}
