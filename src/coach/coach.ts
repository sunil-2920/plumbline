import { ankles, both, headTilt, hips, legLength, nearPts, onSide, sideLean, CHECKS, type Check, type CheckId, type PoseId, type Measures, type Recorder } from '../analysis/checks'
import type { CoachId as ExerciseId } from '../workout/moves'
import { angleAt, dist, facing, floorSide, frontLeg, heelLift, lean, median, nearSide, tilt } from '../analysis/geometry'
import { LM, sidePts, type Frame, type Side } from '../pose/types'

type Reading = Record<string, number>
interface Fault {
  id: string
  /** Spoken and shown while moving. Short, and says what to do rather than what is wrong. */
  cue: string
  /** For the summary. Words in {braces} are only for someone who entered a weight. */
  tip: string
  /** What went well when this never happened. Finishes with “every time”. */
  good?: string
  /** `live` faults are judged on every frame, `end` faults once per repetition from its deepest reading. */
  at: 'live' | 'end'
  when: (r: Reading) => boolean
  /** A reminder only. Every other fault means the repetition, or that part of a hold, does not count. */
  soft?: boolean
  /** It was a different movement, so nothing else about it is worth correcting. */
  wrong?: boolean
  /** The limit in the easier version, where a smaller movement is enough. Only for how far someone goes, never for how well. */
  small?: (r: Reading) => boolean
  /** `good` is only claimed when this held all the way through every repetition. Being just inside the limit is not praise. */
  clean?: (r: Reading) => boolean
}
interface Common {
  /** The check whose camera view, drawing and demo figure this exercise shares. */
  like: (s: Side) => PoseId
  /** For movements that are not also a check. */
  view?: Check['view']
  floor?: boolean
  patient?: boolean
  /** False once someone has clearly left the exercise position, which ends the set. */
  inPose?: (f: Frame) => boolean
  sides: boolean
  setup: (side: string) => string
  todo: (side: string) => string
  required?: (f: Frame, s: Side) => number[]
  ready?: Check['ready']
  leg?: Check['leg']
  bent?: boolean
  faults: Fault[]
  /** Said when the same problem keeps coming back. {Braces} as in `tip`. */
  easier: string
  /** What this camera view cannot judge. Always shown. */
  blind: string
}
/** Feet apart front to back, side-on, as a share of leg length. */
const stride = (f: Frame, base: Frame[]) => Math.abs(f.pts[LM.ankleL].x - f.pts[LM.ankleR].x) / legLength(base) * 100
const shoulderWidth = (f: Frame) => Math.abs(f.pts[LM.shoulderL].x - f.pts[LM.shoulderR].x)
const shouldersUp = (f: Frame) => hips(f).y - (f.pts[LM.shoulderL].y + f.pts[LM.shoulderR].y) / 2
const hipDrop = (f: Frame, base: Frame[], s: Side) => { const h = (g: Frame) => sidePts(g, s).ankle.y - hips(g).y; return (at(base, h) - h(f)) / legLength(base) * 100 }
/** `v` in a reading is how far into the movement the person is. */
interface RepSpec extends Common { mode: 'reps'; count: number; begin: number; end: number; min: number; relative?: boolean; read: (f: Frame, base: Frame[], top: Frame, s: Side) => Reading | null; starts?: (f: Frame, s: Side) => boolean; notReady?: string; /** What went wrong when a repetition leaves the exercise position halfway. */ stray?: Fault }
interface HoldSpec extends Common { mode: 'hold'; seconds: number; read: (f: Frame, base: Frame[], s: Side) => Reading; inPosition: (r: Reading) => boolean; back: (side: string, r: Reading) => string; /** A reading that must not swing by more than `range` within a few seconds. */ steady?: { key: string; range: number; fault: Fault } }
type Spec = RepSpec | HoldSpec

const other = (s: Side): Side => (s === 'L' ? 'R' : 'L')
const at = (base: Frame[], g: (f: Frame) => number) => median(base.map(g))
const slow: Fault = { id: 'fast', at: 'end', soft: true, when: r => r.lowerMs < 700, cue: 'Slower on the way down', tip: 'Take about 3 seconds to lower. Slow repetitions build more control.' }
/** Hinging folds the hips while the knees stay nearly still. Squatting bends the knees at least as much as the trunk tips, even in a half squat. */
const squatting: Fault = { id: 'knee', at: 'live', wrong: true, /* Tipping far forward on straight legs can briefly read as 50° of knee bend, so the plain limit stays well above that. */ when: r => (r.knee > 70 && r.knee > r.v * 0.9) || (r.knee > 35 && r.knee > r.v * 1.1), cue: 'That’s a squat. Hips back, not down', tip: 'Some repetitions were squats, so they didn’t count. Keep your knees almost still and send your hips straight back, as if closing a car door behind you.' }
const hinging: Fault = { id: 'hinge', at: 'end', wrong: true, when: r => r.depth < 42 && r.trunk > 42, cue: 'Bend your knees and sit down', tip: 'Some repetitions were bows, not squats, so they didn’t count. Bend your knees and sit down between your heels.' }
/** Kneeling and sitting on the floor also bend the knees a lot, so the knees have to stay well above the feet and the hips off the floor. */
const grounded: Fault = { id: 'floor', at: 'end', wrong: true, when: r => r.kneeUp < 22 || r.v > 82, cue: 'Stay on your feet', tip: 'You knelt or sat on the floor, so those didn’t count. Keep both feet flat and only your hips go down.' }
const staggered: Fault = { id: 'feet', at: 'end', wrong: true, when: r => r.stride > 32, cue: 'Keep your feet side by side', tip: 'One foot was in front of the other, so those didn’t count. Stand with your feet side by side.' }
/** For lifts where the weight comes down in the second half. */
const drop: Fault = { id: 'fast', at: 'end', soft: true, when: r => r.backMs < 450, cue: 'Lower it slowly', tip: 'You lowered too fast. Take about 2 seconds on the way down.' }

/** Bend at the hips when lying face down, in degrees from straight. Positive is sagging toward the floor. */
const hipSag = (f: Frame) => {
  const p = sidePts(f, floorSide(f)), a = 180 - angleAt(p.shoulder, p.hip, p.knee), u = (p.hip.x - p.shoulder.x) / ((p.knee.x - p.shoulder.x) || 1)
  return p.hip.y > p.shoulder.y + (p.knee.y - p.shoulder.y) * u ? a : -a
}
const lying = (f: Frame) => { const p = sidePts(f, floorSide(f)); return Math.abs(p.shoulder.x - p.hip.x) > Math.abs(p.shoulder.y - p.hip.y) * 1.2 }
const elbowOf = (f: Frame, s: Side) => { const p = sidePts(f, s); return angleAt(p.shoulder, p.elbow, p.wrist) }
const trunkLength = (base: Frame[]) => median(base.map(b => { const p = sidePts(b, 'L'), q = sidePts(b, 'R'); return (dist(p.shoulder, p.hip) + dist(q.shoulder, q.hip)) / 2 }))
const floorPts = (f: Frame) => onSide(floorSide(f), 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle')
const HIPS: Fault[] = [
  { id: 'sag', at: 'live', when: r => r.sag > 15, cue: 'Lift your hips', tip: 'Your hips sagged. Squeeze your buttocks and tuck your ribs down to keep one straight line.' },
  { id: 'pike', at: 'live', when: r => r.sag < -24, cue: 'Lower your hips a little', tip: 'Your hips were too high. Bring them down into one straight line.' },
]

/**
 * Lying flat is as straight a line as a good plank, so straightness alone cannot tell them apart. In trunk lengths:
 * `up` is the shoulder above the elbow, `hip` the hip above the floor between elbow and toes, `slope` the shoulder above the hip.
 */
function offFloor(f: Frame) {
  const p = sidePts(f, floorSide(f)), t = dist(p.shoulder, p.hip) || 1, u = (p.hip.x - p.elbow.x) / ((p.toe.x - p.elbow.x) || 1)
  return { up: (p.elbow.y - p.shoulder.y) / t, arm: Math.atan2(Math.abs(p.elbow.x - p.shoulder.x), p.elbow.y - p.shoulder.y) * 180 / Math.PI, hip: (p.elbow.y + (p.toe.y - p.elbow.y) * u - p.hip.y) / t, slope: (p.hip.y - p.shoulder.y) / t }
}
const onFloor = (r: Reading) => r.up < 0.42 || r.arm > 50 || (r.hip < 0.28 && r.slope < 0.08)
/** Shoulder height above the hand, in trunk lengths. High with straight arms in a push-up, near zero when lying down. */
const pressedUp = (f: Frame) => { const p = sidePts(f, floorSide(f)); return (p.wrist.y - p.shoulder.y) / dist(p.shoulder, p.hip) }
/** Hips lower than when standing at the start, in trunk lengths. */
const dipped = (f: Frame, base: Frame[]) => (hips(f).y - at(base, g => hips(g).y)) / trunkLength(base)
const nearArm = (f: Frame) => onSide(nearSide(f), 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle')

/** Nose against the middle of the ears, in pixels. Turning the head moves it; tilting does not. */
const noseOff = (f: Frame) => f.pts[LM.nose].x - (f.pts[LM.earL].x + f.pts[LM.earR].x) / 2

const oneLeg = (step: boolean): RepSpec => ({
  mode: 'reps', count: step ? 8 : 6, like: s => `slSquat${s}`, sides: true, relative: true, begin: 4, end: 2.5, min: 6,
  setup: side => step ? `Face the camera standing on a low step, beside a wall. Your ${side} leg does the work.` : `Face the camera in front of a high seat, with something sturdy to hold.`,
  todo: side => step ? `Slowly lower your other heel toward the floor, then push back up with your ${side} leg.` : `Stand on your ${side} leg and lower slowly toward the seat, then stand back up.`,
  read: (f, base, top, s) => {
    const leg = legLength(base), p = sidePts(f, s), gap = (g: Frame) => sidePts(g, s).ankle.y - sidePts(g, other(s)).ankle.y, out = s === 'L' ? 1 : -1 // image right is the person's left
    return {
      v: (at(base, b => sidePts(b, s).ankle.y - hips(b).y) - (sidePts(top, s).ankle.y - hips(f).y)) / leg * 100,
      kneeIn: (sidePts(top, s).ankle.x - p.knee.x) * out / leg * 100 - Math.max(0, (at(base, b => sidePts(b, s).ankle.x - sidePts(b, s).knee.x)) * out / leg * 100), sway: (sideLean(f) - at(base, sideLean)) * out,
      /* How far the free foot has moved against the standing one. Zero in a squat on two legs. */ foot: Math.abs(gap(f) - gap(top)) / leg * 100, tall: shouldersUp(f) / at(base, shouldersUp),
    }
  },
  starts: step ? undefined : (f, s) => (sidePts(f, s).ankle.y - sidePts(f, other(s)).ankle.y) / trunkLength([f]) > 0.1,
  notReady: 'Lift your other foot first',
  faults: [
    { id: 'legs', at: 'end', wrong: true, /* On the floor, a foot lifted toward the camera can look level, so there the start position is checked instead. */ when: r => step && r.foot < 3, cue: 'Use one leg only', tip: 'Both feet stayed level, so those didn’t count. Keep your weight on one leg.' },
    { id: 'bow', at: 'end', wrong: true, when: r => r.tall < 0.55, cue: 'Bend your knee, not your back', tip: 'You bowed forward instead of bending your knee, so those didn’t count.' },
    { id: 'knee', at: 'live', when: r => r.kneeIn > 3, cue: 'Push your knee out over your toes', tip: 'Your knee drifted inward. Aim it over your middle toes and go only as low as you can control.', good: 'You kept your knee in line', clean: r => r.kneeIn < 2 },
    { id: 'sway', at: 'live', when: r => r.sway > 14, cue: 'Keep your trunk upright', tip: 'You leaned over your standing leg. Stay tall, and hold on lightly if you need to.', good: 'You kept your trunk upright', clean: r => r.sway < 8 },
    slow,
  ],
  easier: step ? 'Use a lower step, or hold the wall.' : 'Use a higher seat, or keep the other foot lightly on the floor.',
  blind: `Knee drift looks smaller to the camera than it is, so watch your knee in a mirror too.${step ? '' : ' The camera can’t tell if your other foot touches down partway.'}`,
})

export const COACHED: Partial<Record<ExerciseId, Spec>> = {
  squat: {
    mode: 'reps', count: 8, patient: true, like: () => 'squatSide', sides: false, begin: 10, end: 6, min: 14,
    setup: () => 'Stand side-on to the camera, feet shoulder width apart.',
    todo: () => 'Sit down as low as you can control with your chest up, then stand up fully.',
    read: (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), leg = legLength(base)
      return { v: (at(base, b => ankles(b).y - hips(b).y) - (ankles(f).y - hips(f).y)) / leg * 100, depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, facing(base[0])), stride: stride(f, base), kneeUp: (p.ankle.y - p.knee.y) / leg * 100 }
    },
    faults: [
      grounded, staggered, hinging,
      { id: 'trunk', at: 'live', when: r => r.trunk > 56, cue: 'Chest up', tip: 'You leaned a long way forward. Keep your chest facing ahead.{ If that’s hard, use less weight.}', good: 'You kept your chest up', clean: r => r.trunk < 48 },
      { id: 'shallow', at: 'end', when: r => r.depth < 78, small: r => r.depth < 50, cue: 'Go a little lower', tip: 'Some squats were too shallow to count. Sit lower, or squat to a chair if that’s too hard.', good: 'You went low enough' },
      slow,
    ],
    easier: 'Squat to a chair.{ Or use less weight.}', blind: 'The camera can’t reliably see a rounded back, heels lifting, or knees caving in from the side.',
  },
  pushup: {
    mode: 'reps', count: 8, patient: true, floor: true, view: 'side', bent: true, like: () => 'pushup', sides: false, begin: 32, end: 22, min: 40,
    setup: () => 'Put the camera low, with your phone turned sideways. Get into push-up position side-on, arms straight. Knees down is fine.',
    todo: () => 'Lower your chest until your elbows are bent about square, then push up. Keep one straight line.',
    required: floorPts, inPose: lying,
    ready: f => !lying(f) ? 'Get into push-up position' : pressedUp(f) < 0.65 ? 'Push up until your arms are straight' : elbowOf(f, floorSide(f)) < 140 ? 'Straighten your arms to start' : null,
    read: (f, base, top) => { const s = floorSide(base[0]), bend = 180 - elbowOf(f, s); return { v: bend - at(base, b => 180 - elbowOf(b, s)), bend, sag: hipSag(f), low: pressedUp(top) - pressedUp(f) } },
    starts: f => pressedUp(f) > 0.65, notReady: 'You’re on the floor. Push up until your arms are straight',
    faults: [{ id: 'arms', at: 'end', wrong: true, when: r => r.low < 0.04 || (r.low < 0.12 && r.bend > 68), cue: 'Lower your whole body, not just your arms', tip: 'Your arms bent but your chest didn’t go down, so those didn’t count. Lower your whole body in one line.' }, ...HIPS, { id: 'shallow', at: 'end', when: r => r.bend < 68, cue: 'Go a little lower', tip: 'Go lower, until your elbows are bent about square. If that’s too hard, put your knees down.', good: 'You went low enough' }],
    easier: 'Put your knees down, or put your hands on a bench or table.', blind: 'From the side, the camera can’t see your elbows flaring out.',
  },
  plank: {
    mode: 'hold', seconds: 30, patient: true, floor: true, view: 'side', bent: true, like: () => 'plank', sides: false,
    setup: () => 'Put the camera low, with your phone turned sideways. Lie side-on to it, up on your forearms with your hips lifted.',
    todo: () => 'Hold one straight line from your shoulders to your feet, and keep breathing.',
    required: f => onSide(floorSide(f), 'shoulder', 'elbow', 'hip', 'knee', 'ankle'),
    ready: f => (!lying(f) || Math.abs(hipSag(f)) >= 50 ? 'Get into plank position' : onFloor(offFloor(f)) ? 'Lift your body up onto your forearms' : null),
    read: f => ({ sag: hipSag(f), lying: lying(f) ? 1 : 0, ...offFloor(f), elbow: elbowOf(f, floorSide(f)) }), inPosition: r => r.lying === 1 && r.sag > -55 && r.up < 1.3 && !onFloor(r), back: (_side, r) => (r.lying === 1 && onFloor(r) ? 'You’re on the floor. Lift your chest and hips up' : 'Get back into your plank'),
    steady: { key: 'elbow', range: 45, fault: { id: 'moving', at: 'live', when: () => false, cue: 'Hold still', tip: 'You were moving up and down. A plank is one still hold.' } },
    faults: [{ id: 'arms', at: 'live', when: r => r.elbow > 140, cue: 'Come down onto your forearms', tip: 'Your arms were straight. Rest on your forearms, elbows under your shoulders.' }, { ...HIPS[0], when: r => r.sag > 15 || (r.sag > 6 && r.hip < 0.3) }, HIPS[1]], easier: 'Put your knees down, or do shorter holds.', blind: 'The camera can’t tell whether you are holding your breath or feeling it in your back. Stop if your lower back aches.',
  },
  rdl: {
    mode: 'reps', count: 8, patient: true, view: 'side', bent: true, like: () => 'rdl', sides: false, begin: 15, end: 9, min: 22,
    setup: () => 'Stand tall, side-on to the camera, with the weight against your thighs and your knees soft.',
    todo: () => 'Push your hips straight back, slide the weight down your legs, then stand tall.',
    required: nearArm,
    read: (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), d = facing(base[0])
      return { v: lean(p.hip, p.shoulder, d) - at(base, b => lean(sidePts(b, s).hip, sidePts(b, s).shoulder, d)), knee: 180 - angleAt(p.hip, p.knee, p.ankle), out: (p.wrist.x - p.ankle.x) * d / legLength(base) * 100 }
    },
    faults: [
      squatting,
      { id: 'out', at: 'live', when: r => r.v > 25 && r.out > 32, cue: 'Keep the weight close to your legs', tip: 'Your hands drifted forward, which loads your back. Slide them down your legs.', good: 'You kept your hands close to your legs' },
      { id: 'shallow', at: 'end', when: r => r.v < 35, cue: 'Tip a little further, back flat', tip: 'Some didn’t go far enough to count. Tip further forward until your hamstrings tighten, but only while your back stays flat.' },
      slow,
    ],
    easier: 'Go only as far as your back stays flat.{ Use less weight too.}', blind: 'The camera can’t tell whether your back is flat or rounded, so good marks here don’t mean a heavy lift is safe. Start light and ask someone to watch your back.',
  },
  press: {
    mode: 'reps', count: 8, patient: true, view: 'front', like: () => 'press', sides: false, begin: 25, end: 15, min: 34,
    setup: () => 'Face the camera with the weight at your shoulders. Leave room above your head in the picture.',
    todo: () => 'Press straight up until your arms are straight, then lower slowly to your shoulders.',
    required: () => both('shoulder', 'elbow', 'wrist', 'hip'),
    ready: f => {
      const t = trunkLength([f]), sh = Math.min(f.pts[LM.shoulderL].y, f.pts[LM.shoulderR].y)
      if (f.pts[LM.nose].y < t * 0.6) return 'Step back, to leave room above your head'
      return ([LM.wristL, LM.wristR] as const).some(i => f.pts[i].y > sh + t * 0.35 || f.pts[i].y < sh - t * 0.75) ? 'Bring the weight to your shoulders' : null
    },
    read: (f, base, top) => {
      const t = trunkLength(base), up = (g: Frame, s: Side) => { const p = sidePts(g, s); return (p.shoulder.y - p.wrist.y) / t * 100 }, l = up(f, 'L') - at(base, b => up(b, 'L')), r = up(f, 'R') - at(base, b => up(b, 'R'))
      return { v: (l + r) / 2, /* Straightness shows a lagging arm far more clearly than hand height, which the weights partly hide. */ gap: elbowOf(f, 'L') - elbowOf(f, 'R'), elbow: Math.max(elbowOf(f, 'L'), elbowOf(f, 'R')), wide: Math.abs(f.pts[LM.wristL].x - f.pts[LM.wristR].x) / at(base, shoulderWidth), sway: Math.abs(sideLean(f) - at(base, sideLean)), dip: Math.max(dipped(f, base), dipped(top, base)) }
    },
    starts: f => Math.min(elbowOf(f, 'L'), elbowOf(f, 'R')) < 150, notReady: 'Start with the weight at your shoulders',
    faults: [
      { id: 'raise', at: 'end', wrong: true, when: r => r.before < -45, cue: 'Start from your shoulders, not your hips', tip: 'You swung the weight up from your hips, so those didn’t count. Lower it only to your shoulders, then press.' },
      { id: 'wide', at: 'live', wrong: true, when: r => r.wide > 3.4, cue: 'Press straight up, not out to the sides', tip: 'Your arms swung out to the sides, so those didn’t count. Press straight up from your shoulders.' },
      { id: 'legs', at: 'end', when: r => r.dip > 0.13, cue: 'Keep your legs still', tip: 'You bounced up with your legs. Press with your arms only.{ Use less weight if you need to.}', good: 'You kept your legs still' },
      { id: 'left', at: 'live', when: r => r.v > 28 && r.gap < -18, cue: 'Push your left arm up level', tip: 'Your left arm lagged behind. Press both together.{ Try a lighter weight.}' },
      { id: 'right', at: 'live', when: r => r.v > 28 && r.gap > 18, cue: 'Push your right arm up level', tip: 'Your right arm lagged behind. Press both together.{ Try a lighter weight.}' },
      { id: 'sway', at: 'live', when: r => r.sway > 9, cue: 'Stand tall, don’t lean', tip: 'You leaned to one side. Brace your stomach and press straight up.' },
      { id: 'short', at: 'end', when: r => r.elbow < 138, cue: 'Press all the way up', tip: 'Finish each press with your arms straight.', good: 'You pressed all the way up' },
      drop,
    ],
    easier: 'Press one arm at a time.{ Or use less weight.}', blind: 'From the front, the camera can’t see your lower back arching. Keep your ribs down.',
  },
  curl: {
    mode: 'reps', count: 10, patient: true, view: 'side', like: () => 'curl', sides: false, begin: 35, end: 25, min: 50,
    setup: () => 'Stand side-on to the camera with your arms straight by your sides.',
    todo: () => 'Curl both arms up together without moving your upper arms, then lower slowly until they are straight.',
    required: nearArm,
    inPose: f => { const p = sidePts(f, nearSide(f)); return p.elbow.y - p.shoulder.y > dist(p.shoulder, p.elbow) * 0.3 },
    stray: { id: 'raise', at: 'live', wrong: true, when: () => false, cue: 'Keep your elbows down by your sides', tip: 'You lifted your upper arms, so those didn’t count. Only your forearms should move.' },
    ready: f => (elbowOf(f, nearSide(f)) < 130 ? 'Let your arms hang straight' : null),
    read: (f, base) => {
      const s = nearSide(base[0]), d = facing(base[0]), p = sidePts(f, s), bend = 180 - elbowOf(f, s), up = (g: Frame) => { const q = sidePts(g, s); return lean(q.hip, q.shoulder, d) }, arm = (g: Frame) => { const q = sidePts(g, s); return Math.atan2((q.elbow.x - q.shoulder.x) * d, q.elbow.y - q.shoulder.y) * 180 / Math.PI }
      return { v: bend - at(base, b => 180 - elbowOf(b, s)), bend, back: at(base, up) - lean(p.hip, p.shoulder, d), drift: arm(f) - at(base, arm), dip: dipped(f, base) }
    },
    faults: [
      { id: 'legs', at: 'live', when: r => r.dip > 0.2, cue: 'Stand tall, keep your legs still', tip: 'You bent your knees while curling. Stand tall and move only your forearms.' },
      { id: 'bow', at: 'live', when: r => r.back < -18 && r.dip <= 0.2, cue: 'Stand up straight', tip: 'You bowed forward while curling. Stand tall and move only your forearms.' },
      { id: 'swing', at: 'live', when: r => r.back > 9, cue: 'Stand still, don’t swing', tip: 'You swung your body to help. Keep your trunk still.{ Try a lighter weight.}', good: 'You didn’t swing' },
      { id: 'drift', at: 'live', when: r => r.drift > 14 && r.back < 9, cue: 'Keep your elbows by your sides', tip: 'Your elbows moved forward. Pin them to your sides.' },
      { id: 'short', at: 'end', when: r => r.bend < 100, cue: 'Curl all the way up', tip: 'Curl higher, until your hands are near your shoulders.', good: 'You curled all the way up' },
      drop,
    ],
    easier: 'Do one arm at a time.{ Or use less weight.}', blind: 'Side-on, the camera only judges the arm nearest to it. Swap sides between sets.',
  },
  gobletSquat: {
    mode: 'reps', count: 8, like: () => 'squatSide', sides: false, begin: 10, end: 6, min: 14,
    setup: () => 'Stand side-on to the camera with a chair behind you, feet shoulder width apart.',
    todo: () => 'Reach forward, lower slowly until you touch the chair, then stand up fully.',
    read: (f, base) => {
      const s = nearSide(base[0]), p = sidePts(f, s), leg = legLength(base)
      return { v: (at(base, b => ankles(b).y - hips(b).y) - (ankles(f).y - hips(f).y)) / leg * 100, depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, facing(base[0])), stride: stride(f, base), kneeUp: (p.ankle.y - p.knee.y) / leg * 100 }
    },
    faults: [
      grounded, staggered, hinging,
      { id: 'trunk', at: 'live', when: r => r.trunk > 56, cue: 'Lift your chest', tip: 'You leaned a long way forward. Reach your arms out and keep your chest facing ahead.', good: 'You kept your chest up', clean: r => r.trunk < 48 },
      { id: 'shallow', at: 'end', when: r => r.depth < 72, small: r => r.depth < 45, cue: 'Go a little lower', tip: 'Some were too shallow to count. Lower until you touch the chair, or use a higher chair if that’s uncomfortable.', good: 'You went low enough' },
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
      return { v: (at(base, b => ankles(b).y - hips(b).y) - (ankles(f).y - hips(f).y)) / leg * 100, depth: 180 - angleAt(p.hip, p.knee, p.ankle), trunk: lean(p.hip, p.shoulder, facing(base[0])), stride: stride(f, base), back: (() => { const q = sidePts(f, other(frontLeg(f))); return 180 - angleAt(q.hip, q.knee, q.ankle) })() }
    },
    faults: [
      { id: 'feet', at: 'end', wrong: true, when: r => r.stride < 28, cue: 'Take a long step first', tip: 'Your feet were too close together, so those didn’t count. Take a long step forward and keep your feet there.' },
      { id: 'back', at: 'end', wrong: true, when: r => r.back < 35, cue: 'Bend your back knee too', tip: 'Only your front knee bent, so those didn’t count. Lower your back knee straight toward the floor.' },
      { id: 'trunk', at: 'live', when: r => r.trunk > 28, cue: 'Bring your trunk upright', tip: 'You tipped forward. Think of moving straight down like a lift.', good: 'You kept your trunk upright', clean: r => r.trunk < 20 },
      { id: 'shallow', at: 'end', when: r => r.depth < 48, small: r => r.depth < 30, cue: 'Go a little lower', tip: 'Some were too shallow to count. Go lower, or take a longer step if that’s uncomfortable.', good: 'You went low enough' },
      slow,
    ],
    easier: 'Hold a chair and go only half as deep.', blind: 'From the side, the camera can’t see your knee moving inward, and it can’t be sure which leg is in front.',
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
      squatting,
      { id: 'shallow', at: 'end', when: r => r.v < 32, small: r => r.v < 24, cue: 'Tip a little further forward', tip: 'Some didn’t go far enough to count. Tip further forward until your hamstrings tighten.' },
      slow,
    ],
    easier: 'Stand a foot-length from a wall and reach back to touch it with your hips.', blind: 'The camera can’t tell whether your back is flat or rounded. Check that in a mirror, or ask someone to look.',
  },
  kneeToWall: {
    mode: 'reps', count: 12, like: s => `ankle${s}`, sides: true, leg: 'front', begin: 7, end: 4, /* Barely rocking reads up to 9, a stiff ankle's best about 20. */ min: 12,
    setup: side => `Turn your ${side} side to the camera, facing a wall, with your ${side} foot in front.`,
    todo: () => 'Keep your front heel down, glide that knee toward the wall, then come back. Your back heel can lift.',
    read: (f, base) => {
      const apart = (g: Frame) => Math.abs(g.pts[LM.ankleL].x - g.pts[LM.ankleR].x)
      if (apart(f) < 0.5 * at(base, apart)) return null // legs merged by the tracker
      const shin = (g: Frame) => { const p = sidePts(g, frontLeg(g)); return lean(p.ankle, p.knee, facing(g)) }
      return { v: shin(f) - at(base, shin), heel: heelLift(f, base, frontLeg) }
    },
    faults: [{ id: 'heel', at: 'live', /* Good repetitions read up to 17 with the real tracker. */ when: r => r.heel > 18, cue: 'Keep your front heel down', tip: 'Your front heel seemed to lift. Move your foot closer to the wall so it stays flat.' }],
    easier: 'Move your foot closer to the wall.', blind: 'The camera can’t be sure which leg is in front. It also misses some heel lifts, so feel for your front heel staying down. It can’t see your arch flattening: keep your knee in line with your middle toes.',
  },
  wallAngel: {
    mode: 'reps', count: 8, like: () => 'armsOut', sides: false, begin: 100, end: 92, min: 105,
    setup: () => 'Stand with your back against a wall, facing the camera, with space above your head.',
    todo: () => 'Slide your arms out and up along the wall, then bring your elbows back down below your shoulders.',
    required: () => both('shoulder', 'elbow', 'hip'),
    read: (f, base, top) => { const a = (s: Side) => { const p = sidePts(f, s); return angleAt(p.hip, p.shoulder, p.elbow) }; const l = a('L'), r = a('R'); return { v: (l + r) / 2, gap: l - r, /* Arms raised toward the camera look short as they pass shoulder height, which is where a repetition begins. */ reach: Math.min(...(['L', 'R'] as const).map(s => { const p = sidePts(top, s); return dist(p.shoulder, p.elbow) })) / trunkLength(base) } },
    faults: [
      { id: 'front', at: 'end', wrong: true, when: r => r.reach < 0.32, cue: 'Arms out to the sides, along the wall', tip: 'You raised your arms in front of you, so those didn’t count. Keep your arms against the wall and slide them out and up.' },
      { id: 'left', at: 'end', when: r => r.v > 28 && r.gap < -18, cue: 'Bring your left arm up level with your right', tip: 'Your left arm stayed lower. Move only as high as both arms can go together.' },
      { id: 'right', at: 'end', when: r => r.v > 28 && r.gap > 18, cue: 'Bring your right arm up level with your left', tip: 'Your right arm stayed lower. Move only as high as both arms can go together.' },
    ],
    easier: 'Step your feet forward from the wall and stop at shoulder height.', blind: 'The camera can’t see your lower back coming off the wall. Keep your ribs down.',
  },
  singleLeg: {
    mode: 'hold', seconds: 30, like: s => `balance${s}`, sides: true,
    setup: () => 'Face the camera beside something sturdy you can grab.', todo: side => `Stand on your ${side} leg and hold for up to 30 seconds.`,
    read: (f, base, s) => ({ lift: (sidePts(f, s).ankle.y - sidePts(f, other(s)).ankle.y) / legLength(base) * 100, sway: Math.abs(sideLean(f) - at(base, sideLean)), drop: hipDrop(f, base, s) }),
    steady: { key: 'drop', range: 10, fault: { id: 'moving', at: 'live', when: () => false, cue: 'Hold still', tip: 'You were moving up and down. Stand tall and keep still.' } },
    inPosition: r => r.lift > 7, back: () => 'Lift your other foot',
    faults: [{ id: 'bent', at: 'live', /* Good balances read up to 7 with the real tracker. */ when: r => r.drop > 9, cue: 'Straighten your standing leg', tip: 'You were squatting on your standing leg. Stand up straight and keep still.' }, { id: 'sway', at: 'live', when: r => r.sway > 12, cue: 'Stand tall', tip: 'Your trunk leaned to one side. Stand tall and look at a fixed point.' }],
    easier: 'Rest one finger on a wall.', blind: 'The camera can’t tell whether you are holding on.',
  },
  sideStretch: {
    mode: 'hold', seconds: 20, like: () => 'sideBend', sides: true,
    setup: () => 'Face the camera, feet hip width apart.', todo: side => `Reach up and over to your ${side}, and hold.`,
    read: (f, base, s) => { const out = s === 'L' ? 1 : -1, off = (g: Frame) => (hips(g).x - ankles(g).x) / legLength(base) * 100; return { v: (sideLean(f) - at(base, sideLean)) * out, hips: Math.abs(off(f) - at(base, off)), drop: hipDrop(f, base, s) } },
    inPosition: r => r.v > 11, back: side => `Reach over to your ${side}`,
    faults: [{ id: 'hips', at: 'live', when: r => r.hips > 16, cue: 'Bring your hips back over your feet', tip: 'Your hips slid sideways. Keep your weight even on both feet.' }, { id: 'knee', at: 'live', /* With the real tracker, good stretches read up to 1 and a bent knee about 5. */ when: r => r.drop > 3.5, cue: 'Keep both legs straight', tip: 'You bent a knee instead of your side. Keep both legs straight and bend only at the waist.' }],
    easier: 'Put your lower hand on your hip and bend less.', blind: 'From the front, the camera can’t see you leaning forward.',
  },
  neckStretch: {
    mode: 'hold', seconds: 20, like: () => 'neck', sides: true,
    setup: () => 'Face the camera with your shoulders relaxed.', todo: side => `Take your ${side} ear toward your ${side} shoulder, and hold.`,
    required: () => both('ear', 'shoulder', 'hip'),
    read: (f, base, s) => { const sh = (g: Frame) => tilt(g.pts[LM.shoulderL], g.pts[LM.shoulderR]); return { v: (headTilt(f) - at(base, headTilt)) * (s === 'L' ? 1 : -1), trunk: Math.abs(sideLean(f) - at(base, sideLean)), shoulder: Math.abs(sh(f) - at(base, sh)), face: shoulderWidth(f) / at(base, shoulderWidth), tall: shouldersUp(f) / at(base, shouldersUp), turn: Math.abs(noseOff(f) - at(base, noseOff)) / at(base, g => dist(g.pts[LM.earL], g.pts[LM.earR])) } },
    inPosition: r => r.v > 8 && r.face > 0.6 && r.tall > 0.75, back: side => `Take your ${side} ear toward your shoulder`,
    faults: [
      { id: 'turn', at: 'live', when: r => r.turn > 0.45, cue: 'Face the camera and only tilt', tip: 'You turned your head instead of tilting it. Look straight ahead and bring your ear toward your shoulder.' },
      { id: 'trunk', at: 'live', when: r => r.trunk > 9, cue: 'Keep your trunk still', tip: 'Your whole trunk leaned. Move only your head.' },
      { id: 'shoulder', at: 'live', when: r => r.shoulder > 8, cue: 'Relax your shoulders down', tip: 'One shoulder crept up. Let both shoulders drop.' },
    ],
    easier: 'Tilt less, and hold for 10 seconds.', blind: 'The camera reads neck movement a little low. Go by a mild stretch, not the picture.',
  },
}

export interface SetSummary { mode: 'reps' | 'hold'; /** Good repetitions, or seconds held in good form. Only these count. */ done: number; /** Repetitions, or seconds, that did not count. */ missed: number; target: number; tips: { id: string; tip: string; cue: string; count: number }[]; /** Something that really went well, if anything did. */ well?: string; easier?: string }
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
    tips: () => faults.filter(f => counts.has(f.id)).map(f => ({ id: f.id, tip: f.tip, cue: f.cue, count: counts.get(f.id)! })).sort((a, b) => b.count - a.count),
  }
}

/** Turns an exercise into something the camera runner can play, plus a summary of how it went. */
export function makeCoach(id: ExerciseId, side: Side, target?: number, /** They entered a weight, so advice may mention it. */ loaded = false, /** The easier version: a smaller movement and fewer of them, with the same rules for good form. */ gentle = false): { check: Check; summary: () => SetSummary } {
  const spec: Spec = { ...COACHED[id]! }, name = side === 'L' ? 'left' : 'right'
  if (gentle) {
    spec.faults = spec.faults.map(f => (f.small ? { ...f, when: f.small } : f))
    if (spec.mode === 'reps') spec.count = Math.ceil(spec.count * 0.6); else spec.seconds = Math.ceil(spec.seconds / 2)
  }
  if (target) { if (spec.mode === 'reps') spec.count = target; else spec.seconds = target }
  const known = CHECKS.find(c => c.id === spec.like(side))
  const like: Pick<Check, 'id' | 'name' | 'view' | 'required' | 'ready'> = known ?? { id: spec.like(side) as CheckId, name: id, view: spec.view!, required: () => [] }
  const unclean = new Set<string>(), eyed = spec.faults.filter(f => f.clean)
  const w = watcher([...spec.faults, ...(spec.mode === 'reps' ? spec.stray ? [spec.stray] : [] : spec.steady ? [spec.steady.fault] : [])])
  const sum: SetSummary = { mode: spec.mode, done: 0, missed: 0, target: spec.mode === 'reps' ? spec.count : spec.seconds, tips: [] }

  const repCoach = (sp: RepSpec) => (base: Frame[]): Recorder => {
    let start = 0, lastRep = 0, away = 0, backAt = 0, from = Infinity, top = base[0], rep: { t0: number; low: number; r: Reading; faults: Set<string>; before: number } | null = null, trail: { t: number; v: number }[] = [], nagged = -Infinity, praise = 0, hintAt = 12000
    let message = ''
    return {
      push(f) {
        if (!start) start = f.t
        const r = sp.read(f, base, rep ? top : f, side)
        const label = () => message || `${sum.done} of ${sp.count}`
        const out = (o: { say?: string; bad?: boolean; peak?: boolean } = {}) => ({ fraction: sum.done / sp.count, label: label(), peak: false, done: sum.done >= sp.count || sum.missed >= (sum.done ? Math.max(5, sp.count) : 5) || f.t - start > Math.max(150000, sp.count * 12000) || over(f), ...o })
        // Stopping short of the target is normal, so a pause or getting out of position ends the set.
        away = spec.inPose && !spec.inPose(f) ? away || f.t : 0
        /** Strict: a repetition with a real fault is named, not counted. */
        const miss = (t: number, why: Fault[]) => {
          sum.missed++; lastRep = t; w.add(why.map(x => x.id)); message = `Not counted. ${why[0].cue}`
          // Three in a row that fail need another way to do it, not the same correction again.
          if (sum.missed === 3 && !sum.done && !why[0].wrong && !gentle) return out({ say: `Not counted. ${why[0].cue}. If that’s hard: ${fit(sp.easier)}`, bad: true })
          const cue = w.talk(t, why[0])
          return out({ say: cue ? `Not counted. ${cue}` : 'Not counted', bad: true })
        }
        const over = (g: Frame) => sum.done + sum.missed > 0 && ((!rep && g.t - lastRep > 15000) || (away > 0 && g.t - away > 2500))
        if (away) {
          if (rep && sp.stray) { rep = null; return miss(f.t, [sp.stray]) }
          rep = null; return out()
        }
        // Someone doing a different movement should hear what is wanted, not silence.
        if (!sum.done && !sum.missed && f.t - start > hintAt) { hintAt += 20000; return out({ say: `I haven’t seen a repetition yet. ${sp.todo(name)}` }) }
        if (!r) return out()
        if (!rep) {
          trail = [...trail.filter(x => f.t - x.t < 800), { t: f.t, v: r.v }]
          from = sp.relative ? Math.min(from, r.v) : 0
          if (r.v - from > sp.begin) {
            if (sp.starts && !sp.starts(f, side)) {
              if (f.t - nagged > 5000) { nagged = f.t; message = sp.notReady!; return out({ say: sp.notReady, bad: true }) }
              return out({ bad: !!message })
            }
            message = ''; top = f; rep = { t0: f.t, low: f.t, r, faults: new Set(), before: Math.min(...trail.map(x => x.v)) }; w.next()
          }
          return out()
        }
        const d = r.v - from, best = rep.r.v - from
        let peak = false
        if (d > best) { rep.low = f.t; rep.r = r; peak = true }
        eyed.forEach(x => { if (!x.clean!(r)) unclean.add(x.id) })
        const bad = w.live(f.t, r)
        bad.forEach(b => rep!.faults.add(b.id))
        // A tracking glitch can look like standing up for a frame or two, so the return has to last.
        if (d >= (sp.relative ? Math.max(sp.end, best * 0.4) : sp.end)) backAt = 0
        else backAt ||= f.t
        if (backAt && f.t - backAt >= 130) {
          const deep = { ...rep.r, v: best, /* The lowest point in the moment before it began. */ before: rep.before, lowerMs: rep.low - rep.t0, backMs: backAt - rep.low }, faults = rep.faults, took = backAt - rep.t0
          rep = null; backAt = 0; from = Infinity; message = ''
          if (best < sp.min || took < 500) return out() // a wobble, not a repetition
          const hit = sp.faults.filter(x => (x.at === 'live' ? faults.has(x.id) : x.when(deep))), bads = hit.filter(x => !x.soft), wrong = hit.find(x => x.wrong)
          if (bads.length) return miss(f.t, wrong ? [wrong] : bads)
          sum.done++; lastRep = f.t; w.add(hit.map(x => x.id))
          const cue = sum.done < sp.count && hit[0] ? w.talk(f.t, hit[0]) : undefined
          if (cue) message = cue
          return out({ say: cue ? `${sum.done}. ${cue}` : !hit.length && sum.done > 1 && ++praise % 2 ? `${sum.done}. Good` : `${sum.done}` })
        }
        if (bad[0]) { message = bad[0].cue; return out({ say: w.talk(f.t, bad[0]), bad: true, peak }) }
        message = ''
        return out({ peak })
      },
      finish: (): Measures => (sum.done ? { done: { value: sum.done, sd: 0, n: sum.done } } : {}),
    }
  }

  const holdCoach = (sp: HoldSpec) => (base: Frame[]): Recorder => {
    let start = 0, last = 0, lastIn = 0, held = 0, lost = 0, since0 = 0, told0 = -Infinity, first = false, bad0 = '', recent: { t: number; v: number }[] = [], half = false, was = false, left0 = -Infinity
    return {
      push(f) {
        if (!start) { start = last = since0 = f.t }
        const dt = Math.min(200, f.t - last); last = f.t
        const r = sp.read(f, base, side)
        const left = () => Math.max(0, Math.ceil(sp.seconds - held / 1000))
        if (!sp.inPosition(r)) {
          bad0 = ''
          // Dropping out again and again deserves an answer at once, not only after a long rest.
          const again = was && f.t - left0 < 8000 && f.t - told0 > QUIET
          if (was) { left0 = f.t; was = false; since0 = f.t; first = true }
          const say = again || f.t - since0 > (first ? 1500 : 5000) ? sp.back(name, r) : undefined
          if (say) { since0 = told0 = f.t; first = false }
          return { fraction: held / sp.seconds / 1000, label: sp.back(name, r), peak: false, done: f.t - start > Math.max(120000, sp.seconds * 2500) || (held > 3000 && f.t - lastIn > 10000), say, bad: f.t - start > 4000 }
        }
        was = true; lastIn = f.t
        if (sp.steady) recent = [...recent.filter(x => f.t - x.t < 4000), { t: f.t, v: r[sp.steady.key] }]
        const seen = recent.map(x => x.v), bad = w.live(f.t, r)[0] ?? (sp.steady && Math.max(...seen) - Math.min(...seen) > sp.steady.range ? sp.steady.fault : undefined)
        // Strict: the clock only runs while the form is good.
        if (!bad) { held += dt; bad0 = '' } else { lost += dt; if (bad.id !== bad0) { w.add([bad.id]); bad0 = bad.id } }
        sum.done = Math.min(sp.seconds, Math.round(held / 1000)); sum.missed = Math.round(lost / 1000)
        let say = bad ? w.talk(f.t, bad) : undefined
        if (!say && !half && held > sp.seconds * 500) { half = true; say = 'Halfway' }
        return { fraction: held / sp.seconds / 1000, label: bad ? `Paused. ${bad.cue}` : `Hold, ${left()} s`, peak: held > 1500 && held < 1560, done: held >= sp.seconds * 1000 || lost >= Math.max(15, sp.seconds) * 1000, say, bad: !!bad }
      },
      finish: (): Measures => (sum.done ? { held: { value: sum.done, sd: 0, n: 1 } } : {}),
    }
  }

  const fit = (text: string) => text.replace(/\{([^}]*)\}/g, loaded ? '$1' : '')
  /** Only what was judged on every repetition. One that was a different movement gets no other verdict, so then nothing is claimed. */
  const well = () => {
    if (spec.mode === 'hold') return sum.done >= 3 ? `You held good form for ${sum.done} seconds.` : undefined
    const other = spec.faults.some(f => f.wrong && w.counts.has(f.id)) || (spec.stray && w.counts.has(spec.stray.id))
    const f = sum.done + sum.missed >= 2 && !other ? spec.faults.find(x => x.good && !w.counts.has(x.id) && !unclean.has(x.id)) : undefined
    return f ? `${f.good} every time.` : sum.done ? `${sum.done === 1 ? 'One repetition' : `${sum.done} repetitions`} had good form.` : undefined
  }

  return {
    check: {
      ...like, near: spec.sides && like.view === 'side' ? side : undefined, leg: spec.leg, bent: spec.bent, floor: spec.floor, patient: spec.patient, keys: undefined,
      setup: spec.setup(name), todo: spec.todo(name), say: gentle ? `The easier version. ${fit(spec.easier)} ${spec.setup(name)}` : `${spec.setup(name)} When I say go: ${spec.todo(name)}`,
      required: spec.required ? f => spec.required!(f, side) : spec.leg ? f => onSide(frontLeg(f), 'shoulder', 'hip', 'knee', 'ankle', ...(id === 'kneeToWall' ? ['heel', 'toe'] : [])) : like.required,
      ready: spec.leg ? like.ready : spec.ready,
      record: spec.mode === 'reps' ? repCoach(spec) : holdCoach(spec),
    },
    summary: () => {
      // One quick repetition is not a habit. Anything that cost a repetition is always explained.
      const tips = w.tips().filter(t => t.count > 1 || !spec.faults.find(f => f.id === t.id)?.soft), hard = sum.missed >= sum.done && (spec.mode === 'hold' || sum.missed >= 3)
      tips.forEach(t => { t.tip = fit(t.tip) })
      return { ...sum, tips, well: well(), easier: hard ? fit(spec.easier) : undefined }
    },
  }
}
