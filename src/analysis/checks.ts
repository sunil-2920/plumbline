import type { Frame, Side } from '../pose/types'
import { LM, sidePts } from '../pose/types'
import { angleAt, dist, facing, frontLeg, heelLift, lean, median, mid, nearSide, sd, tilt } from './geometry'

export type CheckId = 'postureFront' | 'postureSide' | 'squatFront' | 'squatSide' | 'overhead' | 'ankleL' | 'ankleR' | 'balanceL' | 'balanceR'
  | 'shoulderRotL' | 'shoulderRotR' | 'hamL' | 'hamR' | 'hipRotL' | 'hipRotR' | 'hipExtL' | 'hipExtR' | 'sideBend' | 'fold' | 'neck'
  | 'walk' | 'lungeL' | 'lungeR' | 'slSquatL' | 'slSquatR' | 'armsOut' | 'handBack'
/** Movements that only the workout coach uses. */
export type PoseId = CheckId | 'pushup' | 'plank' | 'rdl' | 'press' | 'curl'
export interface Measure { value: number; sd: number; n: number }
export type Measures = Record<string, Measure>

export interface Progress { fraction: number; label: string; done: boolean; /** This frame is the best one so far to keep as a picture. */ peak: boolean; /** Form coaching: words to speak now, and whether something needs fixing. */ say?: string; bad?: boolean }
/** Collects one check's frames. `base` holds the frames from the countdown, when the person stands still. */
export interface Recorder { push(f: Frame): Progress; finish(): Measures }

export interface Check {
  id: CheckId
  name: string
  view: 'front' | 'side'
  /** For side views where it matters which side is nearest the camera. */
  near?: Side
  /** For checks with one leg ahead: measure the leg in this position, because the tracker mixes up left and right side-on. */
  leg?: 'front' | 'back'
  /** The body folds or a leg rises, so 'head above hips' style sanity tests do not apply. */
  bent?: boolean
  /** The person walks in and out of the picture, so missing frames are expected. */
  roams?: boolean
  /** Lying along the picture, so up-and-down tests do not apply. */
  floor?: boolean
  /** Give extra time to pick up a weight or get down on the floor. */
  patient?: boolean
  /** Filmed from behind. The tracker often mistakes a back for a front, so sides come from the picture, and the app cannot tell if someone ignores the instruction. */
  back?: boolean
  /** Every number a complete check gives. A missing one is reported as not seen, never guessed. */
  keys?: string[]
  setup: string
  todo: string
  say: string
  required: (f: Frame) => number[]
  /** Anything else that must be right before starting. */
  ready?: (f: Frame) => string | null
  record: (base: Frame[]) => Recorder
}

const one = (value: number): Measure => ({ value, sd: 0, n: 1 })
const many = (a: number[]): Measure => ({ value: median(a), sd: sd(a), n: a.length })
const secs = (ms: number) => `${Math.max(0, Math.ceil(ms / 1000))} s`

export const hips = (f: Frame) => mid(f.pts[LM.hipL], f.pts[LM.hipR])
export const ankles = (f: Frame) => mid(f.pts[LM.ankleL], f.pts[LM.ankleR])
export const legLength = (base: Frame[]) => median(base.map(f => dist(hips(f), ankles(f))))

/** Stand still and take the middle value of everything seen. */
function hold(ms: number, read: (f: Frame) => Record<string, number>) {
  return (): Recorder => {
    let start = 0
    const rows: Record<string, number>[] = []
    return {
      push(f) {
        if (!rows.length) start = f.t
        rows.push(read(f))
        const el = f.t - start
        return { fraction: el / ms, label: `Hold still, ${secs(ms - el)}`, done: el >= ms, peak: rows.length === 1 || (el > ms / 2 && el < ms / 2 + 60) }
      },
      finish: () => Object.fromEntries(Object.keys(rows[0] ?? {}).map(k => [k, { ...many(rows.map(r => r[k])), n: 1 }])),
    }
  }
}

export const REPS = 5
/** Count squats from hip height, then measure each one around its lowest point. */
interface RepOptions { count: number; noun: string; begin: number; end: number; min: number; /** Which ankle height the hips drop toward. */ foot: (f: Frame) => number; /** Judge each repetition against the height it started from, for when standing height itself shifts. */ relative?: boolean; /** Must be true as a repetition starts, or it does not count. */ ready?: (f: Frame) => boolean }
const SQUAT: RepOptions = { count: REPS, noun: 'squats', begin: 0.1, end: 0.06, min: 0.15, foot: f => ankles(f).y }
function reps(read: (f: Frame, base: Frame[], top: Frame) => Record<string, number>, o = SQUAT) {
  return (base: Frame[]): Recorder => {
    const leg = legLength(base)
    const drop = (f: Frame) => (stand - (o.foot(f) - hips(f).y)) / leg
    const stand = median(base.map(f => o.foot(f) - hips(f).y))
    const done: Record<string, number>[] = []
    let cur: { d: number; m: Record<string, number> }[] | null = null
    let deepest = 0, start = 0, from = Infinity, max = 0, counts = true, top = base[0]
    return {
      push(f) {
        if (!start) start = f.t
        const raw = drop(f)
        let peak = false
        if (!cur) from = o.relative ? Math.min(from, raw) : 0
        const d = raw - from
        if (!cur && d > o.begin) { cur = []; max = 0; counts = o.ready?.(f) ?? true; top = f }
        if (cur) {
          cur.push({ d, m: read(f, base, top) })
          max = Math.max(max, d)
          if (d > deepest) { deepest = d; peak = true }
          if (d < (o.relative ? Math.max(o.end, max * 0.4) : o.end)) {
            const low = cur.filter(c => c.d > max * 0.92).map(c => c.m)
            if (counts && max > o.min && low.length) { // smaller dips are shuffling, not repetitions
              done.push(Object.fromEntries(Object.keys(low[0]).map(k => [k, median(low.map(r => r[k]))])))
            }
            cur = null; from = Infinity
          }
        }
        return { fraction: done.length / o.count, label: `${done.length} of ${o.count} ${o.noun}`, done: done.length >= o.count || f.t - start > 60000, peak }
      },
      finish: () => done.length ? Object.fromEntries(Object.keys(done[0]).map(k => [k, many(done.map(r => r[k]))])) : {},
    }
  }
}

/** Move slowly to your furthest point. Uses the average of the best half second, so one noisy frame cannot win. */
function reach(ms: number, read: (f: Frame, base: Frame[]) => { score: number; valid: boolean; extra?: Record<string, number> } | null, key: string, label: string) {
  return (base: Frame[]): Recorder => {
    let start = 0, best = -Infinity
    const rows: { score: number; extra: Record<string, number> }[] = [], invalid: number[] = []
    return {
      push(f) {
        if (!start) start = f.t
        const r = read(f, base)
        const peak = !!r?.valid && r.score > best + 0.5
        if (!r) { /* unusable frame */ } else if (r.valid) { rows.push({ score: r.score, extra: r.extra ?? {} }); best = Math.max(best, r.score) } else invalid.push(r.score)
        const el = f.t - start
        return { fraction: el / ms, label: `${label}, ${secs(ms - el)}`, done: el >= ms, peak }
      },
      finish() {
        if (rows.length < 5) return {}
        const top = [...rows].sort((a, b) => b.score - a.score).slice(0, 15)
        const out: Measures = { [key]: { value: median(top.map(r => r.score)), sd: sd(top.map(r => r.score)), n: 1 } }
        // How much further they got while doing it wrong, such as with the heel up.
        const over = invalid.length < 10 ? 0 : median(invalid.sort((a, b) => b - a).slice(0, 15)) - out[key].value
        out.beyond = one(Math.max(0, over))
        for (const k of Object.keys(top[0].extra)) out[k] = one(median(top.map(r => r.extra[k])))
        return out
      },
    }
  }
}

export const TURN = 7000
/** Move as far as possible one way, then the other. Each direction keeps the average of its best half second. */
function range(read: (f: Frame, base: Frame[]) => Record<string, number> | null, cues: string[], turn = TURN) {
  return (base: Frame[]): Recorder => {
    let start = 0
    const rows: Record<string, number>[] = [], best: Record<string, number> = {}
    return {
      push(f) {
        if (!start) start = f.t
        const r = read(f, base), el = f.t - start
        let peak = false
        if (r) { rows.push(r); for (const k in r) if (r[k] > (best[k] ?? 5) + 0.5) { best[k] = r[k]; peak = true } }
        const i = Math.min(cues.length - 1, Math.floor(el / turn))
        return { fraction: el / (cues.length * turn), label: `${cues[i]}, ${secs((i + 1) * turn - el)}`, done: el >= cues.length * turn, peak }
      },
      finish: () => rows.length < 30 ? {} : Object.fromEntries(Object.keys(rows[0]).filter(k => rows.filter(r => r[k] > 0).length >= 8).map(k => {
        const top = rows.map(r => r[k]).filter(v => v > 0).sort((a, b) => b - a).slice(0, 15)
        return [k, { value: Math.max(0, median(top)), sd: sd(top), n: 1 }]
      })),
    }
  }
}

export const HOLD_S = 20
function balance(stance: Side) {
  const lifted: Side = stance === 'L' ? 'R' : 'L'
  return (base: Frame[]): Recorder => {
    const leg = legLength(base)
    const level = median(base.map(f => tilt(f.pts[LM.hipL], f.pts[LM.hipR])))
    let start = 0, up = 0, down = 0, best = 0, tilts: number[] = [], bestTilts: number[] = []
    const close = (t: number) => { if (up && t - up > best) { best = t - up; bestTilts = tilts } up = 0; tilts = [] }
    let last = 0
    return {
      push(f) {
        if (!start) start = f.t
        last = f.t
        const raised = (sidePts(f, stance).ankle.y - sidePts(f, lifted).ankle.y) / leg > 0.07
        if (raised) {
          if (!up) up = f.t
          // Positive means the lifted side has dropped.
          const change = tilt(f.pts[LM.hipL], f.pts[LM.hipR]) - level
          if (f.t - up > 700) tilts.push(stance === 'L' ? change : -change)
        } else { if (up) down = f.t; close(f.t) }
        const held = up ? f.t - up : 0
        return {
          fraction: held / (HOLD_S * 1000),
          label: up ? `Holding, ${Math.floor(held / 1000)} s` : best ? 'Lift it again if you can' : `Lift your ${lifted === 'L' ? 'left' : 'right'} foot`,
          done: held >= HOLD_S * 1000 || f.t - start > 45000 || (!up && best > 0 && f.t - down > 8000),
          peak: held > 1000 && held < 1060,
        }
      },
      finish() {
        close(last)
        const out: Measures = { hold: one(Math.min(HOLD_S, best / 1000)) }
        if (bestTilts.length > 10) out.hipDrop = { ...many(bestTilts), n: 1 }
        return out
      },
    }
  }
}

export const both = (...n: string[]) => n.flatMap(k => [LM[`${k}L` as keyof typeof LM], LM[`${k}R` as keyof typeof LM]])
export const onSide = (s: Side, ...n: string[]) => n.map(k => LM[`${k}${s}` as keyof typeof LM])
export const nearPts = (...n: string[]) => (f: Frame) => onSide(nearSide(f), ...n)

/** How far a knee has moved toward the body's midline from above its ankle, as a share of leg length. */
function kneeIn(f: Frame, s: Side, leg: number, feet = f) {
  const a = sidePts(feet, s).ankle, other = sidePts(feet, s === 'L' ? 'R' : 'L').ankle
  return ((sidePts(f, s).knee.x - a.x) * Math.sign(other.x - a.x)) / leg * 100
}

const ankle = (s: Side): Check => ({
  id: `ankle${s}`, name: `${s === 'L' ? 'Left' : 'Right'} ankle bend`, view: 'side', near: s, leg: 'front',
  setup: `Turn so your ${s === 'L' ? 'left' : 'right'} side faces the camera, with that foot in front.`,
  todo: 'Keep your front heel down. Slowly push that knee as far forward past your toes as it will go. Your back heel can lift.',
  say: `Turn your ${s === 'L' ? 'left' : 'right'} side to the camera and step that foot forward. Keep your front heel down, and slowly push that knee as far forward as it will go. Your back heel can lift.`,
  required: f => onSide(frontLeg(f), 'shoulder', 'hip', 'knee', 'ankle', 'heel', 'toe'),
  ready: f => Math.abs(f.pts[LM.ankleL].x - f.pts[LM.ankleR].x) < 0.25 * dist(hips(f), ankles(f)) ? `Step your ${s === 'L' ? 'left' : 'right'} foot further forward` : null,
  record: reach(10000, (f, base) => {
    const apart = (g: Frame) => Math.abs(g.pts[LM.ankleL].x - g.pts[LM.ankleR].x)
    if (apart(f) < 0.5 * median(base.map(apart))) return null // the tracker has merged both legs into one
    const p = sidePts(f, frontLeg(f))
    return { score: lean(p.ankle, p.knee, facing(f)), valid: heelLift(f, base, frontLeg) < 8 }
  }, 'shin', 'Knee forward, heel down'),
})

const balanceCheck = (s: Side): Check => {
  const [st, li] = s === 'L' ? ['left', 'right'] : ['right', 'left']
  return {
    id: `balance${s}`, name: `Balance on ${st} leg`, view: 'front',
    setup: 'Face the camera beside a wall or sturdy chair you can grab.',
    todo: `Stand on your ${st} leg and lift your ${li} foot behind or in front of you. Hold up to ${HOLD_S} seconds.`,
    say: `Face the camera, with something sturdy to grab. When I say go, stand on your ${st} leg and lift your ${li} foot.`,
    required: () => both('shoulder', 'hip', 'knee', 'ankle'),
    record: balance(s),
  }
}

const LRname = (s: Side) => (s === 'L' ? 'left' : 'right')
const Cap = (s: Side) => (s === 'L' ? 'Left' : 'Right')

/** Upper arm points at the camera, so the forearm turns flat to the picture: the one view where a single camera sees shoulder rotation. */
const shoulderRot = (s: Side): Check => ({
  id: `shoulderRot${s}`, name: `${Cap(s)} shoulder rotation`, view: 'side', near: s,
  setup: `Turn your ${LRname(s)} side to the camera. Lift that elbow out to shoulder height, pointing at the camera, with your forearm pointing straight ahead of you.`,
  todo: 'Keep the elbow up and still. Turn your hand up and back as far as it goes, then down and back as far as it goes.',
  say: `Turn your ${LRname(s)} side to the camera. Lift that elbow to shoulder height, pointing at the camera, elbow bent, hand pointing straight ahead.`,
  required: () => onSide(s, 'shoulder', 'elbow', 'wrist', 'hip'),
  // Also a test of the tracker: an arm pointing at the camera is hard to place, so it must read a level forearm as level first.
  ready: f => {
    const p = sidePts(f, s), trunk = dist(p.shoulder, p.hip)
    if (dist(p.shoulder, p.elbow) > 0.35 * trunk) return 'Lift your elbow, pointing it at the camera'
    return Math.abs(lean(p.elbow, p.wrist, facing(f)) - 90) > 25 || dist(p.elbow, p.wrist) < 0.25 * trunk ? 'Point your hand straight ahead, forearm level' : null
  },
  record: range((f, base) => {
    const p = sidePts(f, s), d = facing(base[0]), trunk = median(base.map(b => { const q = sidePts(b, s); return dist(q.shoulder, q.hip) }))
    // Elbow dropped or arm not pointing at the camera: the forearm angle would mean something else.
    if (dist(p.shoulder, p.elbow) > 0.35 * trunk || dist(p.elbow, p.wrist) < 0.25 * trunk) return null
    // 0 is forearm straight ahead, 90 straight up. Leaning back is taken off.
    const er = Math.atan2(p.elbow.y - p.wrist.y, (p.wrist.x - p.elbow.x) * d) * 180 / Math.PI + lean(p.hip, p.shoulder, d)
    return { er, ir: -er }
  }, ['Hand up and back', 'Now hand down and back']),
})

const hamstring = (s: Side): Check => ({
  id: `ham${s}`, name: `${Cap(s)} hamstring`, view: 'side', near: s, leg: 'front', bent: true,
  setup: `Sit tall on the front edge of a chair with your ${LRname(s)} side to the camera, feet flat, knees bent square.`,
  todo: `Keep your back tall and thigh still. Slowly straighten your ${LRname(s)} knee as far as it goes.`,
  say: `Sit tall on the edge of a chair, ${LRname(s)} side to the camera. When I say go, slowly straighten your ${LRname(s)} knee without leaning back.`,
  required: f => onSide(frontLeg(f), 'shoulder', 'hip', 'knee', 'ankle'),
  ready: f => { const p = sidePts(f, nearSide(f)); return Math.abs(lean(p.knee, p.hip, facing(f))) < 45 ? 'Sit down on the chair' : null },
  record: reach(8000, (f, base) => {
    const p = sidePts(f, frontLeg(f)), d = facing(base[0])
    const start = median(base.map(b => { const q = sidePts(b, frontLeg(b)); return lean(q.hip, q.shoulder, d) }))
    return { score: angleAt(p.hip, p.knee, p.ankle), valid: lean(p.hip, p.shoulder, d) > start - 12 }
  }, 'ext', 'Straighten your knee'),
})

const hipRot = (s: Side): Check => ({
  id: `hipRot${s}`, name: `${Cap(s)} hip rotation`, view: 'front',
  setup: 'Sit facing the camera on a high chair or table edge, knees bent square and hip width apart.',
  todo: `Keep your ${LRname(s)} thigh still. Swing that foot out to the side as far as it goes, then in across the other leg.`,
  say: `Sit facing the camera. When I say go, keep your ${LRname(s)} thigh still and swing that foot out to the side, then in across the other leg.`,
  required: () => both('shoulder', 'hip', 'knee', 'ankle'),
  ready: f => (dist(hips(f), ankles(f)) > 1.35 * dist(mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR]), hips(f)) ? 'Sit down facing the camera' : null),
  record: range(f => {
    const p = sidePts(f, s), o = sidePts(f, s === 'L' ? 'R' : 'L')
    const ir = Math.atan2((p.ankle.x - p.knee.x) * Math.sign(p.knee.x - o.knee.x), p.ankle.y - p.knee.y) * 180 / Math.PI
    return { ir, er: -ir }
  }, ['Swing your foot out', 'Now swing it in']),
})

const hipExt = (s: Side): Check => ({
  id: `hipExt${s}`, name: `Front of ${LRname(s)} hip`, view: 'side', near: s, leg: 'back',
  setup: `Stand with your ${LRname(s)} side to the camera, holding a chair or wall with your other hand.`,
  todo: `Stay upright. Slowly take your ${LRname(s)} leg straight back as far as it goes without arching or leaning forward.`,
  say: `Stand ${LRname(s)} side to the camera and hold on to something. When I say go, slowly take your ${LRname(s)} leg straight back, staying upright.`,
  required: f => onSide(nearSide(f), 'shoulder', 'hip', 'knee', 'ankle'),
  record: reach(8000, (f, base) => {
    const back: Side = frontLeg(f) === 'L' ? 'R' : 'L', p = sidePts(f, back), d = facing(base[0])
    // Measured against the trunk, so tipping forward gains nothing.
    return { score: lean(p.knee, p.hip, d) - lean(p.hip, p.shoulder, d), valid: true }
  }, 'ext', 'Leg back, stay upright'),
})

export const sideLean = (f: Frame) => { const h = hips(f), sh = mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR]); return Math.atan2(sh.x - h.x, h.y - sh.y) * 180 / Math.PI }
export const headTilt = (f: Frame) => tilt(f.pts[LM.earR], f.pts[LM.earL]) - tilt(f.pts[LM.shoulderR], f.pts[LM.shoulderL])

const legName = (s: Side) => `${LRname(s)} leg`
const lunge = (s: Side): Check => ({
  id: `lunge${s}`, name: `Lunge, ${LRname(s)} leg in front`, view: 'side', near: s, leg: 'front',
  setup: `Turn your ${LRname(s)} side to the camera. Take a long step forward with your ${LRname(s)} foot and stay there. Hold a chair if you need to.`,
  todo: 'Lower straight down until your back knee is near the floor, or as far as is comfortable. Come back up. Do 3.',
  say: `Turn your ${LRname(s)} side to the camera and take a long step forward with your ${LRname(s)} foot. When I say go, do 3 slow lunges, straight down and up.`,
  required: f => onSide(frontLeg(f), 'shoulder', 'hip', 'knee', 'ankle'),
  ready: f => (Math.abs(f.pts[LM.ankleL].x - f.pts[LM.ankleR].x) < 0.45 * dist(hips(f), ankles(f)) ? 'Take a longer step forward' : null),
  record: reps((f, base) => {
    const p = sidePts(f, frontLeg(f)), d = facing(base[0])
    return { depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, d) }
  }, { ...SQUAT, count: 3, noun: 'lunges' }),
})

const slSquat = (s: Side): Check => {
  const o: Side = s === 'L' ? 'R' : 'L'
  return {
    id: `slSquat${s}`, name: `Single-leg squat, ${LRname(s)}`, view: 'front',
    setup: 'Face the camera beside a wall or sturdy chair you can grab.',
    todo: `Stand on your ${legName(s)} and do 3 small, slow squats. Go only as low as you can control.`,
    say: `Face the camera, with something sturdy to grab. When I say go, stand on your ${legName(s)} and do 3 small, slow squats.`,
    required: () => both('shoulder', 'hip', 'knee', 'ankle'),
    record: reps((f, base, top) => {
      const leg = legLength(base), p = sidePts(f, s)
      const inward = s === 'L' ? -1 : 1 // image right is the person's left
      const side = sideLean(f) - median(base.map(sideLean))
      // The foot is planted, so its place at the start is used: lower down, the tracker drags the ankle along with the knee.
      return { kneeIn: (p.knee.x - sidePts(top, s).ankle.x) * inward / leg * 100, sway: s === 'L' ? side : -side }
    }, { count: 3, noun: 'squats', begin: 0.05, end: 0.03, min: 0.08, relative: true,
      // Checked at the top only: lower down, the tracker tends to merge the lifted foot into the standing one.
      ready: f => (sidePts(f, s).ankle.y - sidePts(f, o).ankle.y) / dist(hips(f), sidePts(f, s).ankle) > 0.05, foot: f => sidePts(f, s).ankle.y }),
  }
}

/** How far up the back a hand reaches: 0 is hip height, 100 is shoulder height. 0 also when the hand is not behind the back. */
function handHeight(f: Frame, s: Side) {
  const w = sidePts(f, s).wrist, h = hips(f), sh = mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR])
  const behind = w.v > 0.3 && Math.abs(w.x - sh.x) < 0.5 * Math.abs(f.pts[LM.shoulderL].x - f.pts[LM.shoulderR].x)
  return behind ? Math.max(0, (h.y - w.y) / (h.y - sh.y) * 100) : 0
}

export const WALK_STEPS = 20
interface Step { t: number; len: number }
/** Finds steps as the moments the feet are furthest apart while the person is moving. */
function walking(base: Frame[]): Recorder {
  const leg = legLength(base)
  const passes: Step[][] = []
  const leans: number[] = []
  const trail: { t: number; x: number }[] = []
  let start = 0, dir = 0, low = Infinity, top: Step | null = null, last = 0, count = 0
  return {
    push(f) {
      if (!start) start = f.t
      const h = hips(f), l = f.pts[LM.ankleL], r = f.pts[LM.ankleR]
      trail.push({ t: f.t, x: h.x })
      while (trail.length > 2 && f.t - trail[0].t > 350) trail.shift()
      const speed = (h.x - trail[0].x) / leg / Math.max(0.05, (f.t - trail[0].t) / 1000)
      const inside = [l, r].every(p => p.x > 0 && p.x < f.w)
      let peak = false
      if (Math.abs(speed) < 0.25 || !inside || f.t - trail[0].t < 150) { low = Infinity; top = null } else {
        const d = Math.sign(speed), sep = Math.abs(l.x - r.x) / leg * 100
        if (d !== dir || f.t - last > 1500) { passes.push([]); dir = d; low = Infinity; top = null }
        last = f.t
        const sh = mid(f.pts[LM.shoulderL], f.pts[LM.shoulderR])
        leans.push(lean(h, sh, d))
        low = Math.min(low, sep)
        if (sep > low + 15 && (!top || sep > top.len)) top = { t: f.t, len: sep }
        if (top && sep < top.len - 12) {
          const pass = passes[passes.length - 1], before = pass[pass.length - 1]
          if (!before || top.t - before.t > 380) { pass.push(top); count++; peak = count === 4 }
          else if (top.len > before.len) pass[pass.length - 1] = top // too soon for a new step: one step that flickered
          low = sep; top = null
        }
      }
      const el = f.t - start
      return { fraction: count / WALK_STEPS, label: `Walk back and forth, ${Math.min(count, WALK_STEPS)} of ${WALK_STEPS} steps`, done: count >= WALK_STEPS || el > 45000, peak }
    },
    finish() {
      const steps = passes.flat()
      if (steps.length < 8) return {}
      const gaps = passes.flatMap(p => p.slice(1).map((s, i) => s.t - p[i].t)).filter(g => g < 1500)
      const out: Measures = { step: one(median(steps.map(s => s.len))), lean: one(median(leans)) }
      if (gaps.length >= 5) out.cadence = one(60000 / median(gaps))
      // Steps alternate, so within a pass every other step belongs to the same leg. Which leg it was cannot be told side-on.
      const uneven = passes.filter(p => p.length >= 3).map(p => { const a = median(p.filter((_, i) => i % 2).map(s => s.len)), b = median(p.filter((_, i) => !(i % 2)).map(s => s.len)); return Math.abs(a - b) / Math.max(a, b) * 100 })
      // Missed or split steps break the every-other-step pattern, and show up as an irregular rhythm.
      const beat = median(gaps), regular = gaps.filter(g => Math.abs(g - beat) < 0.2 * beat).length >= 0.8 * gaps.length
      if (uneven.length >= 2 && regular) out.uneven = one(median(uneven))
      return out
    },
  }
}

export const CHECKS: Check[] = [
  {
    id: 'postureFront', name: 'Standing, front', view: 'front',
    setup: 'Face the camera, feet under your hips, arms relaxed.', todo: 'Stand the way you normally stand and look straight ahead.',
    say: 'Face the camera and stand the way you normally do.',
    required: () => both('shoulder', 'hip', 'knee', 'ankle'),
    record: hold(4000, f => ({
      shoulderTilt: tilt(f.pts[LM.shoulderL], f.pts[LM.shoulderR]),
      hipTilt: tilt(f.pts[LM.hipL], f.pts[LM.hipR]),
    })),
  },
  {
    id: 'squatFront', name: 'Squat, front', view: 'front',
    setup: 'Face the camera, feet shoulder width apart.', todo: `Do ${REPS} slow squats, only as low as is comfortable. Stand up fully each time.`,
    say: `Stay facing the camera, feet shoulder width apart. When I say go, do ${REPS} slow squats.`,
    required: () => both('shoulder', 'hip', 'knee', 'ankle'),
    record: reps((f, base, top) => {
      const leg = legLength(base)
      const off = (g: Frame) => (hips(g).x - ankles(g).x) / leg * 100
      const start = (s: Side) => median(base.map(b => kneeIn(b, s, leg)))
      return {
        kneeInL: kneeIn(f, 'L', leg, top) - Math.max(0, start('L')),
        kneeInR: kneeIn(f, 'R', leg, top) - Math.max(0, start('R')),
        // Image right is the person's left, so positive means shifted to their left.
        shift: off(f) - median(base.map(off)),
      }
    }),
  },
  {
    id: 'sideBend', name: 'Side bend', view: 'front',
    setup: 'Face the camera, feet hip width apart, arms by your sides.', todo: 'Slide one hand down your leg to bend to your left, then do the same to your right. Don’t lean forward.',
    say: 'Face the camera. When I say go, bend sideways to your left as far as is comfortable, then to your right.',
    required: () => both('shoulder', 'hip', 'knee', 'ankle'),
    // Image right is the person's left.
    record: range((f, base) => { const a = sideLean(f) - median(base.map(sideLean)); return { left: a, right: -a } }, ['Bend to your left', 'Now to your right']),
  },
  {
    id: 'neck', name: 'Neck side bend', view: 'front',
    setup: 'Face the camera, shoulders relaxed.', todo: 'Take your left ear toward your left shoulder, then your right ear toward your right shoulder. Keep your shoulders down.',
    say: 'Face the camera. When I say go, take your left ear toward your left shoulder, then your right ear to your right.',
    required: () => both('ear', 'shoulder', 'hip'),
    record: range((f, base) => { const a = headTilt(f) - median(base.map(headTilt)); return { left: a, right: -a } }, ['Left ear to left shoulder', 'Now right ear to right shoulder']),
  },
  {
    id: 'armsOut', name: 'Arms out and up', view: 'front', keys: ['left', 'right'],
    setup: 'Face the camera with space above your head, arms by your sides.', todo: 'Raise both straight arms out to the sides and up as high as they go. Don’t shrug or lean.',
    say: 'Face the camera. When I say go, raise both straight arms out to the sides and up as high as they go.',
    required: () => both('shoulder', 'elbow', 'hip'),
    record: range(f => {
      const a = (s: Side) => { const p = sidePts(f, s); return angleAt(p.hip, p.shoulder, p.elbow) }
      return { left: a('L'), right: a('R') }
    }, ['Arms out and up'], 8000),
  },
  slSquat('L'), slSquat('R'), balanceCheck('L'), balanceCheck('R'),
  {
    id: 'handBack', name: 'Reach behind your back', view: 'front', back: true, keys: ['left', 'right'],
    setup: 'Turn your back to the camera, arms by your sides. Tuck in a loose top.', todo: 'Slide the back of your left hand up your spine as high as it goes. Then do the right.',
    say: 'Turn your back to the camera. When I say go, slide the back of your left hand up your spine as high as it goes, then your right.',
    required: () => both('shoulder', 'hip'),
    record: range(f => ({ left: handHeight(f, 'L'), right: handHeight(f, 'R') }), ['Left hand up your back', 'Now your right hand']),
  },
  {
    id: 'postureSide', name: 'Standing, side', view: 'side',
    setup: 'Turn side-on to the camera, arms relaxed.', todo: 'Stand the way you normally stand and look straight ahead.',
    say: 'Turn side on to the camera and stand the way you normally do.',
    required: nearPts('ear', 'shoulder', 'hip', 'knee', 'ankle'),
    record: hold(4000, f => {
      const p = sidePts(f, nearSide(f)), d = facing(f)
      return { headForward: lean(p.shoulder, p.ear, d), bodyLean: lean(p.ankle, p.shoulder, d) }
    }),
  },
  {
    id: 'squatSide', name: 'Squat, side', view: 'side',
    setup: 'Stay side-on, feet shoulder width apart.', todo: `Do ${REPS} slow squats, only as low as is comfortable. Arms can reach forward.`,
    say: `Stay side on. When I say go, do ${REPS} slow squats.`,
    required: nearPts('shoulder', 'hip', 'knee', 'ankle', 'heel', 'toe'),
    record: reps((f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), d = facing(base[0])
      return {
        depth: 180 - angleAt(p.hip, p.knee, p.ankle),
        trunk: lean(p.hip, p.shoulder, d),
        shin: lean(p.ankle, p.knee, d),
        heelLift: heelLift(f, base, () => s),
      }
    }),
  },
  {
    id: 'overhead', name: 'Overhead reach', view: 'side',
    setup: 'Stay side-on, arms by your sides.', todo: 'Raise both straight arms forward and up as high as they go. Try not to arch your back.',
    say: 'Stay side on. When I say go, raise both arms forward and up as high as they go, without arching your back.',
    required: nearPts('shoulder', 'elbow', 'hip', 'knee', 'ankle'),
    record: reach(7000, (f, base) => {
      const p = sidePts(f, nearSide(base[0])), d = facing(base[0])
      const straight = angleAt(p.shoulder, p.elbow, p.wrist) > 135
      return {
        score: angleAt(p.hip, p.shoulder, p.elbow), valid: straight,
        extra: { arch: -(lean(p.hip, p.shoulder, d) - median(base.map(b => { const q = sidePts(b, nearSide(base[0])); return lean(q.hip, q.shoulder, d) }))) },
      }
    }, 'arm', 'Reach up'),
  },
  {
    id: 'fold', name: 'Forward bend', view: 'side', bent: true,
    setup: 'Stay side-on, feet together, knees straight.', todo: 'Slowly reach down toward your toes with straight knees. Stop at a comfortable stretch, then roll back up.',
    say: 'Stay side on. When I say go, slowly reach down toward your toes, keeping your knees straight.',
    required: nearPts('shoulder', 'wrist', 'hip', 'knee', 'ankle'),
    record: reach(9000, (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s)
      // 100 means wrists level with the ankles. Fingertips reach the floor at about 86.
      return { score: 100 - (p.ankle.y - p.wrist.y) / legLength(base) * 100, valid: angleAt(p.hip, p.knee, p.ankle) > 155 }
    }, 'fold', 'Reach for your toes'),
  },
  {
    id: 'walk', name: 'Walking', view: 'side', roams: true,
    setup: 'Clear a path across the camera’s view. Stand side-on in the middle, 3 metres back if you can.',
    todo: `Walk at your normal pace across the picture, turn, and walk back. Keep going for ${WALK_STEPS} steps.`,
    say: 'Clear a path across the camera’s view and stand side on in the middle. When I say go, walk back and forth across the picture at your normal pace until I say stop.',
    required: () => both('hip', 'knee', 'ankle'),
    record: walking,
  },
  // Grouped by which way the person faces, so they turn as little as possible. Chair checks last.
  shoulderRot('L'), ankle('L'), lunge('L'), hipExt('L'), shoulderRot('R'), ankle('R'), lunge('R'), hipExt('R'),
  hamstring('L'), hamstring('R'), hipRot('L'), hipRot('R'),
]
export const checkById = (id: CheckId) => CHECKS.find(c => c.id === id)!
