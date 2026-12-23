import { LM, sidePts, type Frame, type Pt, type Side } from '../pose/types'

const DEG = 180 / Math.PI
export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) })
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Inside angle at b, 0..180. */
export function angleAt(a: Pt, b: Pt, c: Pt) {
  const d = Math.abs(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)) * DEG
  return d > 180 ? 360 - d : d
}
/** Lean of the segment low→high away from vertical. Positive is toward `dir` (+1 image right, -1 image left). */
export const lean = (low: Pt, high: Pt, dir: number) => Math.atan2((high.x - low.x) * dir, low.y - high.y) * DEG

/** Which way the person faces in a side view: +1 image right, -1 image left. */
export function facing(f: Frame) {
  const l = sidePts(f, 'L'), r = sidePts(f, 'R')
  return Math.sign(l.toe.x - l.heel.x + r.toe.x - r.heel.x) || 1
}
/** The side of the body nearest the camera follows from which way the person faces. */
export const nearSide = (f: Frame): Side => (facing(f) < 0 ? 'L' : 'R')

/** Near side when lying face down: head to image right shows the right side, as when standing. Feet are no guide there. */
export const floorSide = (f: Frame): Side => (f.pts[LM.shoulderL].x + f.pts[LM.shoulderR].x > f.pts[LM.ankleL].x + f.pts[LM.ankleR].x ? 'R' : 'L')

/**
 * The leg that is further forward in a side view. From the side the tracker often swaps left and right legs,
 * so position is trusted over its labels.
 */
export const frontLeg = (f: Frame): Side => ((f.pts[LM.ankleL].x - f.pts[LM.ankleR].x) * facing(f) >= 0 ? 'L' : 'R')

/** Angle of the foot against the floor. Grows when the heel lifts. */
export const footPitch = (f: Frame, s: Side) => { const p = sidePts(f, s); return Math.atan2(p.toe.y - p.heel.y, Math.abs(p.toe.x - p.heel.x)) * DEG }

/**
 * How far the heel has lifted since `base`, in degrees of foot rotation.
 * The tracker's heel point drifts up in deep bends even when the foot is flat, so the ankle must
 * have rotated up around the toes as well. The smaller of the two changes is used.
 */
export function heelLift(f: Frame, base: Frame[], side: (f: Frame) => Side) {
  const roll = (g: Frame) => { const p = sidePts(g, side(g)); return Math.atan2(p.toe.y - p.ankle.y, Math.abs(p.toe.x - p.ankle.x)) * DEG }
  return Math.min(footPitch(f, side(f)) - median(base.map(b => footPitch(b, side(b)))), roll(f) - median(base.map(roll)))
}

const segs = (f: Frame, s: Side) => { const p = sidePts(f, s); return [dist(p.ankle, p.knee), dist(p.knee, p.hip), dist(p.hip, p.shoulder)] }
/** Typical shin, thigh and trunk lengths while standing, to compare later frames with. */
export const bodyLengths = (base: Frame[], side: (f: Frame) => Side) => [0, 1, 2].map(i => median(base.map(f => segs(f, side(f))[i])))
/**
 * False when the tracker has scrambled the body, which it can do while still sounding certain.
 * Bones cannot change length; from the side they also cannot appear to, so that view gets the stricter test.
 */
export function plausible(f: Frame, view: 'front' | 'side', side: (f: Frame) => Side, lengths: number[], bent = false) {
  const bones = () => segs(f, side(f)).every((l, i) => l > lengths[i] * 0.65 && l < lengths[i] * 1.4)
  if (bent) return bones() // folded over or leg raised: up and down no longer tell us anything
  const hipY = (f.pts[LM.hipL].y + f.pts[LM.hipR].y) / 2
  if (f.pts[LM.nose].y > hipY) return false
  const legs: Side[] = view === 'front' ? ['L', 'R'] : [side(f)]
  // In the balance check a foot lifted behind can rise slightly above its knee, so the front view allows a little.
  const slack = view === 'front' ? lengths[0] * 0.3 : 0
  if (legs.some(s => { const p = sidePts(f, s); return p.knee.y > p.ankle.y + slack || p.shoulder.y > p.hip.y })) return false
  return view === 'front' || bones()
}

/** Slope of a left/right pair. Positive means the person's left side is higher. */
export const tilt = (l: Pt, r: Pt) => Math.atan2(r.y - l.y, Math.abs(l.x - r.x)) * DEG

/** Shoulder width against trunk length: large when facing the camera, small when side-on. */
export function frontness(f: Frame) {
  const sl = f.pts[LM.shoulderL], sr = f.pts[LM.shoulderR]
  return Math.abs(sl.x - sr.x) / Math.max(1, dist(mid(sl, sr), mid(f.pts[LM.hipL], f.pts[LM.hipR])))
}
export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN }
export const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
export const sd = (a: number[]) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }
