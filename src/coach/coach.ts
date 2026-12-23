import { ankles, both, checkById, headTilt, hips, legLength, nearPts, onSide, sideLean, type Check, type CheckId, type Measures, type Recorder } from '../analysis/checks'
import type { ExerciseId } from '../analysis/exercises'
import { angleAt, dist, facing, frontLeg, heelLift, lean, median, nearSide, tilt } from '../analysis/geometry'
import { LM, sidePts, type Frame, type Side } from '../pose/types'

type Reading = Record<string, number>
interface Fault {
  id: string
  /** Spoken and shown while moving. Short, and says what to do rather than what is wrong. */
  cue: string
  /** For the summary. */
  tip: string
  /** `live` faults are judged on every frame, `end` faults once per repetition from its deepest reading. */
  at: 'live' | 'end'
  when: (r: Reading) => boolean
}
interface Common {
  /** The check whose camera view, drawing and demo figure this exercise shares. */
  like: (s: Side) => CheckId
  sides: boolean
  setup: (side: string) => string
  todo: (side: string) => string
  required?: (f: Frame, s: Side) => number[]
  ready?: Check['ready']
  leg?: Check['leg']
  bent?: boolean
  faults: Fault[]
  /** Said when the same problem keeps coming back. */
  easier: string
  /** What this camera view cannot judge. Always shown. */
  blind: string
}
/** `v` in a reading is how far into the movement the person is. */
interface RepSpec extends Common { mode: 'reps'; count: number; begin: number; end: number; min: number; relative?: boolean; read: (f: Frame, base: Frame[], top: Frame, s: Side) => Reading | null; starts?: (f: Frame, s: Side) => boolean; notReady?: string }
interface HoldSpec extends Common { mode: 'hold'; seconds: number; read: (f: Frame, base: Frame[], s: Side) => Reading; inPosition: (r: Reading) => boolean; back: (side: string) => string }
type Spec = RepSpec | HoldSpec

const other = (s: Side): Side => (s === 'L' ? 'R' : 'L')
const at = (base: Frame[], g: (f: Frame) => number) => median(base.map(g))
const slow: Fault = { id: 'fast', at: 'end', when: r => r.lowerMs < 700, cue: 'Slower on the way down', tip: 'Take about 3 seconds to lower. Slow repetitions build more control.' }

const oneLeg = (step: boolean): RepSpec => ({
  mode: 'reps', count: step ? 8 : 6, like: s => `slSquat${s}`, sides: true, relative: true, begin: 4, end: 2.5, min: 6,
  setup: side => step ? `Face the camera standing on a low step, beside a wall. Your ${side} leg does the work.` : `Face the camera in front of a high seat, with something sturdy to hold.`,
  todo: side => step ? `Slowly lower your other heel toward the floor, then push back up with your ${side} leg.` : `Stand on your ${side} leg and lower slowly toward the seat, then stand back up.`,
  read: (f, base, top, s) => {
    const leg = legLength(base), p = sidePts(f, s), out = s === 'L' ? 1 : -1 // image right is the person's left
    return {
      v: (at(base, b => sidePts(b, s).ankle.y - hips(b).y) - (sidePts(top, s).ankle.y - hips(f).y)) / leg * 100,
      kneeIn: (sidePts(top, s).ankle.x - p.knee.x) * out / leg * 100, sway: (sideLean(f) - at(base, sideLean)) * out,
    }
  },
  starts: step ? undefined : (f, s) => (sidePts(f, s).ankle.y - sidePts(f, other(s)).ankle.y) / dist(hips(f), sidePts(f, s).ankle) > 0.05,
  notReady: 'Lift your other foot first',
  faults: [
    { id: 'knee', at: 'live', when: r => r.kneeIn > 3, cue: 'Push your knee out over your toes', tip: 'Your knee drifted inward. Aim it over your middle toes and go only as low as you can control.' },
    { id: 'sway', at: 'live', when: r => r.sway > 14, cue: 'Keep your trunk upright', tip: 'You leaned over your standing leg. Stay tall, and hold on lightly if you need to.' },
    slow,
  ],
  easier: step ? 'Use a lower step, or hold the wall.' : 'Use a higher seat, or keep the other foot lightly on the floor.',
  blind: 'Knee drift looks smaller to the camera than it is, so watch your knee in a mirror too.',
})

export const COACHED: Partial<Record<ExerciseId, Spec>> = {
  gobletSquat: {
    mode: 'reps', count: 8, like: () => 'squatSide', sides: false, begin: 10, end: 6, min: 14,
    setup: () => 'Stand side-on to the camera with a chair behind you, feet shoulder width apart.',
    todo: () => 'Reach forward, lower slowly until you touch the chair, then stand up fully.',
    read: (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), leg = legLength(base)
      return { v: (at(base, b => ankles(b).y - hips(b).y) - (ankles(f).y - hips(f).y)) / leg * 100, depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, facing(base[0])) }
    },
    faults: [
      { id: 'trunk', at: 'live', when: r => r.trunk > 56, cue: 'Lift your chest', tip: 'You leaned a long way forward. Reach your arms out and keep your chest facing ahead.' },
      { id: 'shallow', at: 'end', when: r => r.depth < 62, cue: 'Go a little lower if it’s comfortable', tip: 'Go a little lower if it’s comfortable, until you touch the chair.' },
      slow,
    ],
    easier: 'Use a higher chair, or put a cushion on it.', blind: 'The camera can’t reliably see your heels lifting, or your knees caving in from the side. Keep your heels down and your knees over your toes.',
  },
  splitSquat: {
    mode: 'reps', count: 6, like: s => `lunge${s}`, sides: true, leg: 'front', begin: 8, end: 5, min: 11,
    setup: side => `Turn your ${side} side to the camera. Take a long step forward with your ${side} foot, holding a chair.`,
    todo: () => 'Lower straight down as far as is comfortable, then push through your front foot to come up.',
    read: (f, base) => {
      const p = sidePts(f, frontLeg(f)), leg = legLength(base)
      return { v: (at(base, b => ankles(b).y - hips(b).y) - (ankles(f).y - hips(f).y)) / leg * 100, depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, facing(base[0])) }
    },
    faults: [
      { id: 'trunk', at: 'live', when: r => r.trunk > 28, cue: 'Bring your trunk upright', tip: 'You tipped forward. Think of moving straight down like a lift.' },
      { id: 'shallow', at: 'end', when: r => r.depth < 52, cue: 'Go a little lower if it’s comfortable', tip: 'Go a little lower if it’s comfortable.' },
      slow,
    ],
    easier: 'Hold a chair and go only half as deep.', blind: 'From the side, the camera can’t see your knee moving inward.',
  },
  miniSquat: oneLeg(false),
  stepDown: oneLeg(true),
  hinge: {
    mode: 'reps', count: 10, like: () => 'fold', sides: false, bent: true, begin: 15, end: 9, min: 22,
    setup: () => 'Stand side-on to the camera, feet hip width apart, knees soft.',
    todo: () => 'Push your hips straight back and tip forward with a flat back, then squeeze your buttocks to stand.',
    required: f => nearPts('shoulder', 'hip', 'knee', 'ankle')(f),
    read: (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), d = facing(base[0])
      return { v: lean(p.hip, p.shoulder, d) - at(base, b => lean(sidePts(b, s).hip, sidePts(b, s).shoulder, d)), knee: 180 - angleAt(p.hip, p.knee, p.ankle) }
    },
    faults: [
      { id: 'knee', at: 'live', when: r => r.knee > 55, cue: 'Bend your knees less, push your hips back', tip: 'It turned into a squat. Keep a small knee bend and send your hips backward.' },
      { id: 'shallow', at: 'end', when: r => r.v < 32, cue: 'Tip a little further forward', tip: 'Tip further forward until your hamstrings tighten.' },
      slow,
    ],
    easier: 'Stand a foot-length from a wall and reach back to touch it with your hips.', blind: 'The camera can’t tell whether your back is flat or rounded. Check that in a mirror, or ask someone to look.',
  },
  kneeToWall: {
    mode: 'reps', count: 12, like: s => `ankle${s}`, sides: true, leg: 'front', begin: 7, end: 4, min: 9,
    setup: side => `Turn your ${side} side to the camera, facing a wall, with your ${side} foot in front.`,
    todo: () => 'Keep your front heel down, glide that knee toward the wall, then come back. Your back heel can lift.',
    read: (f, base) => {
      const apart = (g: Frame) => Math.abs(g.pts[LM.ankleL].x - g.pts[LM.ankleR].x)
      if (apart(f) < 0.5 * at(base, apart)) return null // legs merged by the tracker
      const shin = (g: Frame) => { const p = sidePts(g, frontLeg(g)); return lean(p.ankle, p.knee, facing(g)) }
      return { v: shin(f) - at(base, shin), heel: heelLift(f, base, frontLeg) }
    },
    faults: [{ id: 'heel', at: 'live', when: r => r.heel > 10, cue: 'Keep your front heel down', tip: 'Your front heel seemed to lift. Move your foot closer to the wall so it stays flat.' }],
    easier: 'Move your foot closer to the wall.', blind: 'The camera misses some heel lifts, so feel for your front heel staying down. It can’t see your arch flattening: keep your knee in line with your middle toes.',
  },
  wallAngel: {
    mode: 'reps', count: 8, like: () => 'armsOut', sides: false, begin: 100, end: 92, min: 105,
    setup: () => 'Stand with your back against a wall, facing the camera, with space above your head.',
    todo: () => 'Slide your arms out and up along the wall, then bring your elbows back down below your shoulders.',
    required: () => both('shoulder', 'elbow', 'hip'),
    read: f => { const a = (s: Side) => { const p = sidePts(f, s); return angleAt(p.hip, p.shoulder, p.elbow) }; const l = a('L'), r = a('R'); return { v: (l + r) / 2, gap: l - r } },
    faults: [
      { id: 'left', at: 'end', when: r => r.gap < -18, cue: 'Bring your left arm up level with your right', tip: 'Your left arm stayed lower. Move only as high as both arms can go together.' },
      { id: 'right', at: 'end', when: r => r.gap > 18, cue: 'Bring your right arm up level with your left', tip: 'Your right arm stayed lower. Move only as high as both arms can go together.' },
    ],
    easier: 'Step your feet forward from the wall and stop at shoulder height.', blind: 'The camera can’t see your lower back coming off the wall. Keep your ribs down.',
  },
  singleLeg: {
    mode: 'hold', seconds: 30, like: s => `balance${s}`, sides: true,
    setup: () => 'Face the camera beside something sturdy you can grab.', todo: side => `Stand on your ${side} leg and hold for up to 30 seconds.`,
    read: (f, base, s) => ({ lift: (sidePts(f, s).ankle.y - sidePts(f, other(s)).ankle.y) / legLength(base) * 100, sway: Math.abs(sideLean(f) - at(base, sideLean)) }),
    inPosition: r => r.lift > 7, back: () => 'Lift your other foot',
    faults: [{ id: 'sway', at: 'live', when: r => r.sway > 12, cue: 'Stand tall', tip: 'Your trunk leaned to one side. Stand tall and look at a fixed point.' }],
    easier: 'Rest one finger on a wall.', blind: 'The camera can’t tell whether you are holding on.',
  },
  sideStretch: {
    mode: 'hold', seconds: 20, like: () => 'sideBend', sides: true,
    setup: () => 'Face the camera, feet hip width apart.', todo: side => `Reach up and over to your ${side}, and hold.`,
    read: (f, base, s) => { const out = s === 'L' ? 1 : -1, off = (g: Frame) => (hips(g).x - ankles(g).x) / legLength(base) * 100; return { v: (sideLean(f) - at(base, sideLean)) * out, hips: Math.abs(off(f) - at(base, off)) } },
    inPosition: r => r.v > 11, back: side => `Reach over to your ${side}`,
    faults: [{ id: 'hips', at: 'live', when: r => r.hips > 16, cue: 'Bring your hips back over your feet', tip: 'Your hips slid sideways. Keep your weight even on both feet.' }],
    easier: 'Put your lower hand on your hip and bend less.', blind: 'From the front, the camera can’t see you leaning forward.',
  },
  neckStretch: {
    mode: 'hold', seconds: 20, like: () => 'neck', sides: true,
    setup: () => 'Face the camera with your shoulders relaxed.', todo: side => `Take your ${side} ear toward your ${side} shoulder, and hold.`,
    required: () => both('ear', 'shoulder', 'hip'),
    read: (f, base, s) => { const sh = (g: Frame) => tilt(g.pts[LM.shoulderL], g.pts[LM.shoulderR]); return { v: (headTilt(f) - at(base, headTilt)) * (s === 'L' ? 1 : -1), trunk: Math.abs(sideLean(f) - at(base, sideLean)), shoulder: Math.abs(sh(f) - at(base, sh)) } },
    inPosition: r => r.v > 9, back: side => `Take your ${side} ear toward your shoulder`,
    faults: [
      { id: 'trunk', at: 'live', when: r => r.trunk > 9, cue: 'Keep your trunk still', tip: 'Your whole trunk leaned. Move only your head.' },
      { id: 'shoulder', at: 'live', when: r => r.shoulder > 8, cue: 'Relax your shoulders down', tip: 'One shoulder crept up. Let both shoulders drop.' },
    ],
    easier: 'Tilt less, and hold for 10 seconds.', blind: 'The camera reads neck movement a little low. Go by a mild stretch, not the picture.',
  },
}

export interface SetSummary { mode: 'reps' | 'hold'; /** Repetitions, or seconds held. */ done: number; target: number; /** Repetitions, or seconds, with nothing to correct. */ clean: number; tips: { id: string; tip: string; count: number }[]; easier?: string }
export const isCoached = (id: ExerciseId) => id in COACHED

/** ms: how long a problem must last, the gap between any two cues, and the gap before repeating one. */
const PERSIST = 300, QUIET = 3500, REMIND = 12000
/** Notices problems that last, and speaks each one sparingly. */
function watcher(faults: Fault[]) {
  const since = new Map<string, number>(), counts = new Map<string, number>()
  let spoke = -Infinity
  const told = new Map<string, number>()
  /** The cue, unless this or another one was spoken too recently. */
  const talk = (t: number, f: Fault) => { if (t - spoke < QUIET || t - (told.get(f.id) ?? -Infinity) < REMIND) return undefined; spoke = t; told.set(f.id, t); return f.cue }
  return {
    counts,
    /** Problems present for long enough to be real and not a tracking wobble. */
    live(t: number, r: Reading) {
      return faults.filter(f => {
        if (f.at !== 'live') return false
        if (!f.when(r)) { since.delete(f.id); return false }
        if (!since.has(f.id)) since.set(f.id, t)
        return t - since.get(f.id)! >= PERSIST
      })
    },
    talk,
    next: () => since.clear(),
    add: (ids: Iterable<string>) => { for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1) },
    tips: () => faults.filter(f => counts.has(f.id)).map(f => ({ id: f.id, tip: f.tip, count: counts.get(f.id)! })).sort((a, b) => b.count - a.count),
  }
}

/** Turns an exercise into something the camera runner can play, plus a summary of how it went. */
export function makeCoach(id: ExerciseId, side: Side): { check: Check; summary: () => SetSummary } {
  const spec = COACHED[id]!, name = side === 'L' ? 'left' : 'right'
  const like = checkById(spec.like(side))
  const w = watcher(spec.faults)
  const sum: SetSummary = { mode: spec.mode, done: 0, clean: 0, target: spec.mode === 'reps' ? spec.count : spec.seconds, tips: [] }

  const repCoach = (sp: RepSpec) => (base: Frame[]): Recorder => {
    let start = 0, from = Infinity, top = base[0], rep: { t0: number; low: number; r: Reading; faults: Set<string>; ok: boolean } | null = null, nagged = -Infinity, praise = 0
    let message = ''
    return {
      push(f) {
        if (!start) start = f.t
        const r = sp.read(f, base, rep ? top : f, side)
        const label = () => message || `${sum.done} of ${sp.count}`
        const out = (o: { say?: string; bad?: boolean; peak?: boolean } = {}) => ({ fraction: sum.done / sp.count, label: label(), peak: false, done: sum.done >= sp.count || f.t - start > 150000, ...o })
        if (!r) return out()
        if (!rep) {
          from = sp.relative ? Math.min(from, r.v) : 0
          if (r.v - from > sp.begin) {
            if (sp.starts && !sp.starts(f, side)) {
              if (f.t - nagged > 5000) { nagged = f.t; message = sp.notReady!; return out({ say: sp.notReady, bad: true }) }
              return out({ bad: !!message })
            }
            message = ''; top = f; rep = { t0: f.t, low: f.t, r, faults: new Set(), ok: true }; w.next()
          }
          return out()
        }
        const d = r.v - from, best = rep.r.v - from
        let peak = false
        if (d > best) { rep.low = f.t; rep.r = r; peak = true }
        const bad = w.live(f.t, r)
        bad.forEach(b => rep!.faults.add(b.id))
        if (d < (sp.relative ? Math.max(sp.end, best * 0.4) : sp.end)) {
          const deep = { ...rep.r, v: best, lowerMs: rep.low - rep.t0 }, faults = rep.faults
          rep = null; from = Infinity; message = ''
          if (best < sp.min) return out() // a wobble, not a repetition
          const ends = sp.faults.filter(x => x.at === 'end' && x.when(deep))
          ends.forEach(x => faults.add(x.id))
          sum.done++; w.add(faults)
          if (!faults.size) sum.clean++
          const finished = sum.done >= sp.count
          let say = `${sum.done}`
          const cue = !finished && ends[0] ? w.talk(f.t, ends[0]) : undefined
          if (cue) { say = `${sum.done}. ${cue}`; message = cue }
          else if (!faults.size && sum.done > 1 && ++praise % 2) say = `${sum.done}. Good`
          return out({ say, bad: !!ends[0] })
        }
        if (bad[0]) { message = bad[0].cue; return out({ say: w.talk(f.t, bad[0]), bad: true, peak }) }
        message = ''
        return out({ peak })
      },
      finish: (): Measures => (sum.done ? { done: { value: sum.done, sd: 0, n: sum.done } } : {}),
    }
  }

  const holdCoach = (sp: HoldSpec) => (base: Frame[]): Recorder => {
    let start = 0, last = 0, held = 0, clean = 0, nagged = -Infinity, bad0 = '', half = false, was = false
    return {
      push(f) {
        if (!start) { start = last = f.t; nagged = f.t }
        const dt = Math.min(200, f.t - last); last = f.t
        const r = sp.read(f, base, side)
        const left = () => Math.max(0, Math.ceil(sp.seconds - held / 1000))
        if (!sp.inPosition(r)) {
          bad0 = ''
          const say = f.t - nagged > (was ? 1500 : 5000) ? sp.back(name) : undefined
          if (say) { nagged = f.t; was = false }
          return { fraction: held / sp.seconds / 1000, label: sp.back(name), peak: false, done: f.t - start > 120000, say, bad: f.t - start > 4000 }
        }
        was = true; nagged = f.t
        held += dt
        const bad = w.live(f.t, r)[0]
        if (!bad) { clean += dt; bad0 = '' } else if (bad.id !== bad0) { w.add([bad.id]); bad0 = bad.id }
        sum.done = Math.min(sp.seconds, Math.round(held / 1000)); sum.clean = Math.min(sum.done, Math.round(clean / 1000))
        let say = bad ? w.talk(f.t, bad) : undefined
        if (!say && !half && held > sp.seconds * 500) { half = true; say = 'Halfway' }
        return { fraction: held / sp.seconds / 1000, label: bad ? bad.cue : `Hold, ${left()} s`, peak: held > 1500 && held < 1560, done: held >= sp.seconds * 1000, say, bad: !!bad }
      },
      finish: (): Measures => (sum.done ? { held: { value: sum.done, sd: 0, n: 1 } } : {}),
    }
  }

  return {
    check: {
      ...like, near: spec.sides && like.view === 'side' ? side : undefined, leg: spec.leg, bent: spec.bent, keys: undefined,
      setup: spec.setup(name), todo: spec.todo(name), say: `${spec.setup(name)} When I say go: ${spec.todo(name)}`,
      required: spec.required ? f => spec.required!(f, side) : spec.leg ? f => onSide(frontLeg(f), 'shoulder', 'hip', 'knee', 'ankle', ...(id === 'kneeToWall' ? ['heel', 'toe'] : [])) : like.required,
      ready: spec.leg ? like.ready : spec.ready,
      record: spec.mode === 'reps' ? repCoach(spec) : holdCoach(spec),
    },
    summary: () => {
      // One odd repetition can be a tracking blip, so it is corrected at the time but not reported as a habit.
      const tips = w.tips().filter(t => spec.mode === 'hold' || t.count > 1 || sum.done < 3)
      return { ...sum, tips, easier: spec.mode === 'reps' && sum.done >= 4 && sum.clean <= sum.done / 2 && tips.some(t => t.count >= 3 && t.id !== 'fast' && t.id !== 'shallow') ? spec.easier : spec.mode === 'hold' && (sum.done < sum.target / 2 || sum.clean < sum.done / 2) ? spec.easier : undefined }
    },
  }
}
