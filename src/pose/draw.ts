import { facing, floorSide, frontLeg, lean, mid, nearSide, tilt, angleAt } from '../analysis/geometry'
import type { PoseId as CheckId } from '../analysis/checks'
import { isFloor, isFrontView, LM, sidePts, type Frame, type Pt, type Side } from './types'

const BONES: [number, number][] = [
  [11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
]
/** The side being measured in a side view. */
const sideFor = (f: Frame, id: CheckId): Side => { const a = frontLeg(f); return isFloor(id) ? floorSide(f) : /^(ankle|ham|lunge)/.test(id) ? a : id.startsWith('hipExt') ? (a === 'L' ? 'R' : 'L') : nearSide(f) }

/** The measurement drawn on the picture: a line, and its number. */
function reading(f: Frame, id: CheckId): { a: Pt; b: Pt; text: string } | null {
  if (id === 'postureFront') { const l = f.pts[LM.shoulderL], r = f.pts[LM.shoulderR]; return { a: l, b: r, text: `${Math.abs(tilt(l, r)).toFixed(1)}°` } }
  if (id.startsWith('balance')) { const l = f.pts[LM.hipL], r = f.pts[LM.hipR]; return { a: l, b: r, text: `${Math.abs(tilt(l, r)).toFixed(0)}°` } }
  if (id === 'squatFront') return null
  if (id === 'armsOut') { const p = sidePts(f, 'L'); return { a: p.shoulder, b: p.elbow, text: `${Math.round(angleAt(p.hip, p.shoulder, p.elbow))}°` } }
  if (id === 'press' || isFloor(id)) return null
  if (id === 'curl') { const p = sidePts(f, nearSide(f)); return { a: p.shoulder, b: p.elbow, text: `${Math.round(180 - angleAt(p.shoulder, p.elbow, p.wrist))}°` } }
  if (id === 'handBack' || id === 'walk') return null
  if (id.startsWith('slSquat')) { const p = sidePts(f, id.endsWith('L') ? 'L' : 'R'); return { a: p.ankle, b: p.knee, text: '' } }
  if (id === 'sideBend') { const h = mid(f.pts[LM.hipL], f.pts[LM.hipR]), s = mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR]); return { a: h, b: s, text: `${Math.round(Math.abs(lean(h, s, 1)))}°` } }
  if (id === 'neck') { const l = f.pts[LM.earL], r = f.pts[LM.earR]; return { a: l, b: r, text: `${Math.round(Math.abs(tilt(l, r) - tilt(f.pts[LM.shoulderL], f.pts[LM.shoulderR])))}°` } }
  if (id.startsWith('hipRot')) { const p = sidePts(f, id.endsWith('L') ? 'L' : 'R'); return { a: p.knee, b: p.ankle, text: `${Math.round(Math.abs(lean(p.ankle, p.knee, 1)))}°` } }
  const p = sidePts(f, sideFor(f, id)), d = facing(f)
  const deg = (n: number) => `${Math.round(Math.abs(n))}°`
  if (id === 'postureSide') return { a: p.shoulder, b: p.ear, text: deg(lean(p.shoulder, p.ear, d)) }
  if (id === 'squatSide' || id === 'rdl' || id.startsWith('lunge')) return { a: p.hip, b: p.shoulder, text: deg(lean(p.hip, p.shoulder, d)) }
  if (id === 'overhead') return { a: p.shoulder, b: p.elbow, text: deg(angleAt(p.hip, p.shoulder, p.elbow)) }
  if (id.startsWith('shoulderRot')) return { a: p.elbow, b: p.wrist, text: deg(Math.atan2(p.elbow.y - p.wrist.y, (p.wrist.x - p.elbow.x) * d) * 180 / Math.PI) }
  if (id.startsWith('ham')) return { a: p.knee, b: p.ankle, text: deg(180 - angleAt(p.hip, p.knee, p.ankle)) }
  if (id.startsWith('hipExt')) return { a: p.hip, b: p.knee, text: deg(lean(p.knee, p.hip, d) - lean(p.hip, p.shoulder, d)) }
  if (id === 'fold') return { a: p.shoulder, b: p.wrist, text: '' }
  return { a: p.ankle, b: p.knee, text: deg(lean(p.ankle, p.knee, d)) }
}

export interface DrawStyle { mirror?: boolean; bone: string; dot: string; accent: string; halo?: string; numbers?: boolean }

export function drawBody(ctx: CanvasRenderingContext2D, f: Frame, id: CheckId, s: DrawStyle) {
  const X = (p: Pt) => (s.mirror ? f.w - p.x : p.x)
  const u = f.h / 100
  const line = (a: Pt, b: Pt, color: string, width: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(X(a), a.y); ctx.lineTo(X(b), b.y); ctx.stroke()
  }
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'

  // The plumb line: straight up from between the feet, or from the near ankle.
  const foot = isFrontView(id) ? mid(f.pts[LM.ankleL], f.pts[LM.ankleR]) : sidePts(f, sideFor(f, id)).ankle
  ctx.setLineDash([u * 1.2, u * 1.4])
  if (isFloor(id)) line(foot, sidePts(f, floorSide(f)).shoulder, s.accent, u * 0.35) // the straight line to hold
  else line({ ...foot, y: foot.y + u * 3 }, { ...foot, y: Math.min(f.pts[0].y - u * 6, foot.y - u * 50) }, s.accent, u * 0.35)
  ctx.setLineDash([])

  const far = isFrontView(id) ? null : sideFor(f, id) === 'L' ? 0 : 1
  for (const pass of s.halo ? [0, 1] : [1]) for (const [a, b] of BONES) {
    const p = f.pts[a], q = f.pts[b]
    if (Math.min(p.v, q.v) < 0.3) continue
    ctx.globalAlpha = far !== null && a % 2 === far && b % 2 === far ? 0.35 : 1
    line(p, q, pass ? s.bone : s.halo!, pass ? u * 0.9 : u * 1.7)
  }
  ctx.globalAlpha = 1
  const ear = mid(f.pts[LM.earL], f.pts[LM.earR]), sh = mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR])
  const r = Math.hypot(ear.x - sh.x, ear.y - sh.y) * 0.5
  ctx.lineWidth = u * 0.9; ctx.strokeStyle = s.bone; ctx.beginPath(); ctx.arc(X(ear), ear.y, r, 0, 7); ctx.stroke()
  ctx.fillStyle = s.dot
  for (const i of [11, 12, 23, 24, 25, 26, 27, 28]) if (f.pts[i].v >= 0.3 && !(far !== null && i % 2 === far)) { ctx.beginPath(); ctx.arc(X(f.pts[i]), f.pts[i].y, u * 1, 0, 7); ctx.fill() }

  const m = s.numbers ? reading(f, id) : null
  if (m) {
    line(m.a, m.b, s.accent, u * 1.1)
    if (m.text) {
    ctx.font = `600 ${u * 6}px "Barlow Condensed", sans-serif`
    const w = ctx.measureText(m.text).width + u * 3
    const x = Math.min(f.w - w - u, Math.max(X(m.a), X(m.b)) + u * 4), y = (m.a.y + m.b.y) / 2
    ctx.fillStyle = s.accent; ctx.beginPath(); ctx.roundRect(x, y - u * 4, w, u * 8, u * 1.5); ctx.fill()
    ctx.fillStyle = '#1b0d05'; ctx.textBaseline = 'middle'; ctx.fillText(m.text, x + u * 1.5, y + u * 0.3)
    }
  }
  ctx.restore()
}
export const LIVE_STYLE: DrawStyle = { bone: '#ffffff', dot: '#ffffff', accent: '#ff7a3d', halo: 'rgba(8,30,35,.55)', numbers: true }
