import type { Frame } from '../pose/types'
import { LM, sideName, type Side } from '../pose/types'
import type { Check, CheckId, Measures, Recorder } from './checks'
import { bodyLengths, floorSide, frontLeg, frontness, mean, nearSide, plausible } from './geometry'

export type Quality = 'good' | 'fair' | 'poor'
export interface CheckResult { id: CheckId; measures: Measures; quality: Quality; /** Why the check gave no usable numbers. */ note?: string; hurt?: boolean; snapshot?: string }
export interface Status { phase: 'intro' | 'setup' | 'countdown' | 'record' | 'done'; message: string; fraction: number; count?: number; peak: boolean; ok: boolean; say?: string; bad?: boolean }

const REPS_ID = /^(squat|lunge|slSquat)/
const SETTLE = 1500, COUNT = 3000, GONE = 12000, STUCK = 25000, SETUP_MAX = 60000

/**
 * How well a point is seen. When one leg is ahead of the other, the tracker may call the front leg the hidden one while placing it
 * correctly, so the clearer of the left/right pair counts there.
 */
const seenBy = (f: Frame, c: Check, i: number) => ((c.leg || c.roams) && i >= 23 ? Math.max(f.pts[i].v, f.pts[i % 2 ? i + 1 : i - 1].v) : f.pts[i].v)

/** Returns what the person must fix before the check can start, or null when the picture is good. */
export const framingProblem = (f: Frame | null, c: Check) => pictureProblem(f, c) ?? (f && c.ready?.(f)) ?? null

function pictureProblem(f: Frame | null, c: Check): string | null {
  if (!f) return 'Step into view'
  // A lying body never fits an upright picture, however far back it is.
  if (c.floor && f.w < f.h) return 'Turn your phone sideways'
  const need = c.required(f)
  const inside = (i: number) => { const p = f.pts[i]; return p.x > 0 && p.x < f.w && p.y > f.h * 0.01 && p.y < f.h * 0.995 }
  const top = f.pts[LM.nose]
  const feet = [LM.ankleL, LM.ankleR]
  if (feet.some(i => need.includes(i)) && !feet.filter(i => need.includes(i)).every(inside)) return 'Step back until your feet show'
  if (!inside(LM.nose)) return 'Move so your head shows'
  if (!need.every(inside)) return 'Move to the middle of the picture'
  if (c.floor) {
    if (Math.abs(top.x - (f.pts[LM.ankleL].x + f.pts[LM.ankleR].x) / 2) / f.w < 0.25) return c.ready?.(f) ?? 'Come a little closer'
    if (mean(need.map(i => seenBy(f, c, i))) < 0.55) return 'More light, or fitted clothes, would help'
    return null
  }
  const tall = (Math.max(f.pts[LM.ankleL].y, f.pts[LM.ankleR].y) - top.y) / f.h
  if (tall < 0.35) return 'Come a little closer'
  if (c.view === 'front' && frontness(f) < (c.back ? 0.25 : 0.45)) return c.back ? 'Turn your back to the camera' : 'Turn to face the camera'
  if (c.view === 'side' && frontness(f) > 0.42) return `Turn ${c.near ? `your ${sideName(c.near)} side to` : 'side-on to'} the camera`
  if (c.near && nearSide(f) !== c.near) return `Turn around: ${sideName(c.near)} side to the camera`
  if (mean(need.map(i => seenBy(f, c, i))) < 0.55) return 'More light, or fitted clothes, would help'
  return null
}

/** Walks a person through one check, hands free: get in position, 3-2-1, move, done. */
export class CheckRunner {
  private phase: Status['phase'] = 'intro'
  private began: number | null = null
  private since = 0
  private bad = 0
  private lastSeen = 0
  private base: Frame[] = []
  private rec: Recorder | null = null
  private vis: number[] = []
  private missed = 0
  private stuck = 0
  private gaveUp = false
  private setupFrom = 0
  private lastOk = 0
  private lengths: number[] = []
  private frames = 0
  private last: Status = { phase: 'intro', message: '', fraction: 0, peak: false, ok: false }
  constructor(readonly check: Check, private introMs = 6000) {}

  private leg = (f: Frame): Side => { const l = this.check.leg, a = frontLeg(f); return this.check.floor ? floorSide(f) : !l ? nearSide(f) : l === 'front' ? a : a === 'L' ? 'R' : 'L' }

  /**
   * Call on each raw frame, before smoothing. The tracker can swap left and right from one frame to the next, and
   * smoothing would then blend the two sides into positions nobody was in. Position in the picture settles it instead.
   */
  prepare(f: Frame): Frame {
    const c = this.check
    const swap = (from: number) => ({ ...f, pts: f.pts.map((p, i) => (i < from ? p : f.pts[i % 2 ? i + 1 : i - 1])) })
    // From behind, the person's left is always image left.
    if (c.back) return f.pts[LM.shoulderL].x > f.pts[LM.shoulderR].x ? swap(7) : f
    // One leg ahead: the tested leg is the front (or back) one, whatever the tracker calls it.
    if (c.leg && c.near) return (frontLeg(f) === c.near) === (c.leg === 'front') ? f : swap(25)
    // Walking: only the distance between the feet is used, so left and right just have to stay consistent.
    if (c.roams) return f.pts[LM.ankleL].x >= f.pts[LM.ankleR].x ? f : swap(25)
    return f
  }

  update(t: number, f: Frame | null): Status {
    return (this.last = this.step(t, f))
  }

  private step(t: number, f: Frame | null): Status {
    const c = this.check
    const st = (message: string, extra: Partial<Status> = {}): Status => ({ phase: this.phase, message, fraction: 0, peak: false, ok: true, ...extra })
    if (this.began === null) this.began = t
    if (this.phase === 'done') return { ...this.last, peak: false, say: undefined }

    if (this.phase === 'intro') {
      if (t - this.began < this.introMs) return st(c.setup)
      this.phase = 'setup'; this.since = 0
    }
    if (this.phase === 'setup') {
      if (!this.setupFrom) this.setupFrom = t
      const p = framingProblem(f, c), slack = c.patient ? 4 : 1
      // The tracker drops single frames even when someone stands still, so brief problems do not restart the wait.
      if (p && this.since && t - this.lastOk < 400) return st('Good, hold there', { fraction: Math.min(1, (t - this.since) / SETTLE) })
      if (!f && t - this.lastOk > 5000) this.setupFrom = t // nobody there: wait as long as it takes
      if (p) {
        this.since = 0
        // Clearly visible but never in the starting position: the camera may simply not see this pose. Move on.
        if (pictureProblem(f, c)) this.stuck = 0; else this.stuck ||= t
        if ((this.stuck && t - this.stuck > STUCK * slack) || t - this.setupFrom > SETUP_MAX * slack) { this.phase = 'done'; this.gaveUp = true; return st('Skipping this one') }
        return st(p, { ok: false })
      }
      this.lastOk = t
      if (!this.since) this.since = t
      if (t - this.since < SETTLE) return st('Good, hold there', { fraction: (t - this.since) / SETTLE })
      this.phase = 'countdown'; this.since = t; this.base = []; this.bad = 0
    }
    if (this.phase === 'countdown') {
      // A single bad frame is normal. Half a second of them means the person moved off.
      if (framingProblem(f, c)) { if (!this.bad) this.bad = t; if (t - this.bad > 500) { this.phase = 'setup'; this.since = 0 } } else { this.bad = 0; this.base.push(f!) }
      const left = COUNT - (t - this.since)
      if (left > 0 || this.base.length < 5) return st('Hold still', { count: Math.max(1, Math.ceil(left / 1000)) })
      this.phase = 'record'; this.rec = c.record(this.base); this.lengths = bodyLengths(this.base, this.leg); this.lastSeen = t
    }
    this.frames++
    const need = f ? c.required(f) : []
    const seen = f && need.every(i => seenBy(f, c, i) > 0.3) && plausible(f, c.view, this.leg, this.lengths, c.bent)
    if (!seen) {
      if (!c.roams) this.missed++
      if (t - this.lastSeen > GONE) { this.phase = 'done'; return st('Lost sight of you') }
      return st(t - this.lastSeen > 700 ? c.roams ? 'Walk back into view' : 'I can’t see you clearly' : this.last.message, { ok: t - this.lastSeen <= 700, fraction: this.last.phase === 'record' ? this.last.fraction : 0 })
    }
    this.lastSeen = t
    this.vis.push(mean(need.map(i => seenBy(f, c, i))))
    const p = this.rec!.push(f)
    if (p.done) this.phase = 'done'
    return st(p.done ? 'Done' : p.label, { fraction: Math.min(1, Math.max(0, p.fraction)), peak: p.peak, say: p.say, bad: p.bad })
  }

  result(): CheckResult {
    const measures = this.rec && this.vis.length ? this.rec.finish() : {}
    const id = this.check.id
    if (!Object.keys(measures).length) return { id, measures, quality: 'poor', note: this.gaveUp ? 'The camera couldn’t confirm the starting position, so it was skipped.' : REPS_ID.test(id) ? 'No full repetition was seen.' : id === 'walk' ? 'Too few clear steps were seen. More space from the camera would help.' : 'The movement was not seen clearly.' }
    const v = mean(this.vis), lost = this.missed / Math.max(1, this.frames)
    let q: Quality = v >= 0.8 && lost < 0.1 ? 'good' : v >= 0.6 && lost < 0.3 ? 'fair' : 'poor'
    const first = Object.values(measures)[0]
    if (REPS_ID.test(id) && first.n < 3) q = q === 'good' ? 'fair' : 'poor'
    // Repeats that disagree with each other mean the tracking was unsteady, however sure the tracker sounded.
    const loose = id.startsWith('ankle') || id === 'overhead' ? 3 : REPS_ID.test(id) || id.startsWith('posture') ? 7 : 5
    const spread = Math.max(...Object.values(measures).map(m => m.sd))
    if (spread > loose * 2) q = 'poor'; else if (spread > loose && q === 'good') q = 'fair'
    return { id, measures, quality: q, note: q === 'poor' ? 'The tracking was too patchy or unsteady to trust.' : this.check.keys?.some(k => !measures[k]) ? 'One side wasn’t seen clearly.' : undefined }
  }
}
