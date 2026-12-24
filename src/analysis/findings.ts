import { isCoached } from '../coach/coach'
import type { CheckId } from './checks'
import { checkById, HOLD_S } from './checks'
import { EXERCISES, type Area, type ExerciseId } from './exercises'
import type { CheckResult } from './runner'

/**
 * Cut-offs for flagging something. These are starting values, NOT clinically validated.
 * A physiotherapist should review them, and they should be tuned against real assessments.
 * [mild, clear]
 */
export const LIMITS = {
  shoulderTilt: [3, 6], hipTilt: [3, 6],
  headForward: [22, 32],
  kneeIn: [6, 11],           // % of leg length
  shift: [6, 10],            // % of leg length
  /* Past the second number the squat coach stops counting, so the report must not call it slight. */ trunk: [48, 56], heelLift: [10, 18],
  armMin: [160, 145], arch: [12, 20],
  shinMin: [35, 28], shinDiff: [7, 12],
  erMin: [75, 55], irMin: [50, 35], rotDiff: [15, 25],
  hamMin: [158, 145],
  hipIrMin: [28, 18], hipErMin: [30, 20],
  hipExtMin: [11, 5],
  bendMin: [21, 14], bendDiff: [7, 12],
  neckMin: [32, 22], neckDiff: [10, 16],
  foldMin: [65, 45],
  armsOutMin: [138, 118], armsOutDiff: [12, 20],
  backMin: [42, 25], backDiff: [16, 28],         // hand height, % of the way from hips to shoulders
  lungeDepthMin: [80, 62], lungeDiff: [14, 24], lungeTrunk: [22, 34],
  slKneeIn: [4.5, 9], slSway: [10, 16],
  stepMin: [56, 42],                             // % of leg length
  stepUneven: [12, 20],                          // % difference
  cadenceMin: [85, 68], walkLean: [8, 13],
  holdMin: [HOLD_S - 1, 10], hipDrop: [7, 12],
} as const

export interface Finding {
  id: string; title: string; level: 'mild' | 'clear'; from: CheckId[]
  /** What the camera measured, in numbers. */
  seen: string
  /** What it might mean. Always worded as a possibility. */
  means: string
  confidence: 'Good reading' | 'Fair reading' | 'Low certainty'
  exercises: ExerciseId[]
}
export interface Report { findings: Finding[]; fine: string[]; unsure: { id: CheckId; why: string }[]; hurt: CheckId[]; plan: { id: ExerciseId; why: string }[]; numbers: Record<string, number> }

const level = (v: number, [mild, clear]: readonly number[]) => {
  const s = clear < mild ? -1 : 1
  return v * s >= clear * s ? 'clear' as const : v * s >= mild * s ? 'mild' as const : null
}
const r0 = (n: number) => Math.round(n)
const LR = (n: number) => (n > 0 ? 'left' : 'right')
export const HURT_AREAS: Record<CheckId, Area[]> = {
  postureFront: ['trunk', 'hip'], postureSide: ['trunk', 'neck'], squatFront: ['knee', 'hip'], squatSide: ['knee', 'hip'],
  overhead: ['shoulder', 'neck', 'trunk'], ankleL: ['ankle'], ankleR: ['ankle'], shoulderRotL: ['shoulder'], shoulderRotR: ['shoulder'], hamL: ['hip', 'knee'], hamR: ['hip', 'knee'], hipRotL: ['hip'], hipRotR: ['hip'],
  hipExtL: ['hip', 'trunk'], hipExtR: ['hip', 'trunk'], sideBend: ['trunk'], fold: ['trunk', 'hip'], neck: ['neck'],
  walk: ['hip', 'knee', 'ankle'], lungeL: ['knee', 'hip'], lungeR: ['knee', 'hip'], slSquatL: ['knee', 'hip'], slSquatR: ['knee', 'hip'], armsOut: ['shoulder', 'neck'], handBack: ['shoulder'], balanceL: ['hip', 'ankle', 'knee'], balanceR: ['hip', 'ankle', 'knee'],
}

/** Left and right versions of a finding share a name. */
export const groupOf = (f: Finding) => f.id.replace(/(-left|-right|-diff|Diff|[LR])$/, '')
export function buildReport(results: CheckResult[]): Report {
  const by = new Map(results.map(r => [r.id, r]))
  const usable = (id: CheckId) => { const r = by.get(id); return r && !r.hurt && r.quality !== 'poor' ? r : undefined }
  const get = (id: CheckId, k: string) => usable(id)?.measures[k]?.value
  const conf = (ids: CheckId[], weak = false): Finding['confidence'] =>
    weak ? 'Low certainty' : ids.every(i => usable(i)?.quality === 'good') ? 'Good reading' : 'Fair reading'
  const findings: Finding[] = [], fine: string[] = []
  const add = (f: Omit<Finding, 'level'> & { level: Finding['level'] | null }, good: string) => { if (f.level) findings.push(f as Finding); else fine.push(good) }

  // Ankles come first: other findings depend on them.
  const heelUp = (id: CheckId) => (get(id, 'beyond') ?? 0) > 6
  const sl = get('ankleL', 'shin'), sr = get('ankleR', 'shin')
  const stiff = ([['ankleL', sl], ['ankleR', sr]] as const).some(([id, v]) => v !== undefined && v < LIMITS.shinMin[0] && !heelUp(id))
  const anklesKnown = sl !== undefined || sr !== undefined
  for (const [s, v] of [['Left', sl], ['Right', sr]] as const) if (v !== undefined) {
    const id: CheckId = s === 'Left' ? 'ankleL' : 'ankleR', lifted = heelUp(id)
    add({ id, title: `${s} ankle bends less than expected`, level: level(v, LIMITS.shinMin), from: [id], seen: `Shin reached ${r0(v)}° forward with the heel down. ${LIMITS.shinMin[0]}° or more is the target.`,
      means: lifted ? 'Your heel seemed to lift as you went further, so the true number may be higher. Repeat it with the heel pressed down.' : 'This often goes with a tight calf or a stiff ankle joint.', confidence: conf([id], lifted), exercises: ['kneeToWall', 'calfStretch'] }, `${s} ankle bends well (${r0(v)}°)`)
  }
  if (sl !== undefined && sr !== undefined && !heelUp('ankleL') && !heelUp('ankleR') && level(Math.abs(sl - sr), LIMITS.shinDiff)) {
    findings.push({ id: 'ankleDiff', title: `${sl < sr ? 'Left' : 'Right'} ankle is stiffer than the other`, level: level(Math.abs(sl - sr), LIMITS.shinDiff)!, from: ['ankleL', 'ankleR'],
      seen: `${r0(sl)}° on the left and ${r0(sr)}° on the right.`, means: 'An old sprain or a tighter calf on one side can cause this.', confidence: conf(['ankleL', 'ankleR']), exercises: ['kneeToWall', 'calfStretch'] })
  }

  const trunk = get('squatSide', 'trunk'), heel = get('squatSide', 'heelLift')
  if (trunk !== undefined) add({ id: 'trunk', title: 'You lean far forward when you squat', level: level(trunk, LIMITS.trunk), from: ['squatSide'],
    seen: `Your trunk leaned ${r0(trunk)}° at the bottom.`,
    means: stiff ? 'Your ankle check was also low, so stiff ankles are a likely reason: if the shin can’t come forward, the trunk has to.'
      : anklesKnown ? 'Your ankles bent well, so this is more likely down to hip or trunk control, or just how you squat. Long thighs also cause it.'
      : 'Stiff ankles, hip control and body proportions can all cause this. The ankle check would help tell them apart.',
    confidence: conf(['squatSide']), exercises: stiff ? ['kneeToWall', 'calfStretch', 'gobletSquat'] : ['gobletSquat', 'deadBug'] }, 'Your forward lean in the squat is in the usual range')
  if (heel !== undefined) add({ id: 'heel', title: 'Your heels lift when you squat', level: level(heel, LIMITS.heelLift), from: ['squatSide'], seen: `Your foot tipped ${r0(heel)}° at the bottom.`,
    means: 'This usually means the squat needs more ankle bend than you have. Heels are hard for a camera to track, so check in a mirror or feel for it.', confidence: conf(['squatSide'], true), exercises: ['kneeToWall', 'calfStretch'] }, 'Your heels stay down when you squat')

  const kl = get('squatFront', 'kneeInL'), kr = get('squatFront', 'kneeInR')
  if (kl !== undefined && kr !== undefined) {
    const a = level(kl, LIMITS.kneeIn), b = level(kr, LIMITS.kneeIn), which = a && b ? 'Both knees move' : a ? 'Left knee moves' : 'Right knee moves'
    add({ id: 'knees', title: `${which} inward when you squat`, level: a === 'clear' || b === 'clear' ? 'clear' : a ?? b, from: ['squatFront'],
      seen: `At the bottom, the left knee was ${r0(Math.max(0, kl))}% and the right ${r0(Math.max(0, kr))}% of leg length inside the ankle.`,
      means: stiff ? 'Hip control and your limited ankle bend could both play a part.' : 'This often reflects hip strength or control.', confidence: conf(['squatFront']), exercises: ['stepDown', 'bandWalk', 'clamshell'] }, 'Your knees track well over your feet')
  }
  const shift = get('squatFront', 'shift')
  if (shift !== undefined) add({ id: 'shift', title: `You shift to your ${LR(shift)} when you squat`, level: level(Math.abs(shift), LIMITS.shift), from: ['squatFront'], seen: `Your hips moved ${r0(Math.abs(shift))}% of leg length to the ${LR(shift)}.`,
    means: 'People often shift away from a stiffer, weaker or previously injured side.', confidence: conf(['squatFront']), exercises: ['stepDown', 'gobletSquat'] }, 'Your weight stays centred when you squat')

  const arm = get('overhead', 'arm'), arch = get('overhead', 'arch')
  if (arm !== undefined) add({ id: 'arm', title: 'Overhead reach is limited', level: level(arm, LIMITS.armMin), from: ['overhead'], seen: `Your arm reached ${r0(arm)}° from your trunk. Straight up is 180°.`,
    means: 'Tight lats, a stiff upper back or a stiff shoulder can each limit this.', confidence: conf(['overhead']), exercises: ['wallAngel', 'latStretch', 'wallSlide', 'thoracic'] }, `Good overhead reach (${r0(arm)}°)`)
  if (arch !== undefined && level(arch, LIMITS.arch)) findings.push({ id: 'arch', title: 'You lean back to get your arms up', level: level(arch, LIMITS.arch)!, from: ['overhead'], seen: `Your trunk tipped back ${r0(arch)}° as you reached.`,
    means: 'Your back may be making up for limited shoulder or upper-back movement.', confidence: conf(['overhead']), exercises: ['deadBug', 'thoracic', 'latStretch'] })

  // Two-sided movements. `pair` flags each short side, then a left/right difference if neither side was flagged for it.
  const pair = (o: { key: string; part: string; move: string; l?: number; r?: number; ids: [CheckId, CheckId]; min: readonly [number, number]; diff?: readonly [number, number]; target: string; means: string; ex: ExerciseId[]; weak?: boolean }) => {
    const sides = [['left', o.l, o.ids[0]], ['right', o.r, o.ids[1]]] as const
    let flagged = false
    for (const [side, v, id] of sides) if (v !== undefined) {
      const lv = level(v, o.min); flagged ||= !!lv
      add({ id: `${o.key}-${side}`, title: `Limited ${o.move} ${o.part.replace('%', side)}`, level: lv, from: [id], seen: `You reached ${r0(v)}°. ${o.target}`, means: o.means, confidence: conf([id], o.weak), exercises: o.ex }, `${o.move.charAt(0).toUpperCase() + o.move.slice(1)} ${o.part.replace('%', side)} is good (${r0(v)}°)`)
    }
    if (!flagged && o.diff && o.l !== undefined && o.r !== undefined && level(Math.abs(o.l - o.r), o.diff))
      findings.push({ id: `${o.key}-diff`, title: `Uneven ${o.move}, less ${o.part.replace('%', o.l < o.r ? 'left' : 'right')}`, level: 'mild', from: [...new Set(o.ids)], seen: `${r0(o.l)}° left and ${r0(o.r)}° right.`, means: 'Both sides are in range, but a gap like this is worth evening out.', confidence: conf(o.ids, o.weak), exercises: o.ex })
  }
  const sR: [CheckId, CheckId] = ['shoulderRotL', 'shoulderRotR'], hR: [CheckId, CheckId] = ['hipRotL', 'hipRotR']
  pair({ key: 'er', part: 'in your % shoulder', move: 'outward rotation', l: get(sR[0], 'er'), r: get(sR[1], 'er'), ids: sR, min: LIMITS.erMin, diff: LIMITS.rotDiff, target: 'Around 90° is typical.',
    means: arm !== undefined && level(arm, LIMITS.armMin) ? 'Your overhead reach was limited too, which points to general shoulder stiffness.' : 'Tight chest muscles or a stiff front of the shoulder often limit this.', ex: ['doorway', 'bandRotation', 'wallSlide'], weak: true })
  pair({ key: 'ir', part: 'in your % shoulder', move: 'inward rotation', l: get(sR[0], 'ir'), r: get(sR[1], 'ir'), ids: sR, min: LIMITS.irMin, diff: LIMITS.rotDiff, target: 'Around 60 to 70° is typical.',
    means: 'Often goes with tightness at the back of the shoulder. Throwing or racket sports can also shift this.', ex: ['crossBody', 'bandRotation'], weak: true })
  pair({ key: 'hipIr', part: 'in your % hip', move: 'inward rotation', l: get(hR[0], 'ir'), r: get(hR[1], 'ir'), ids: hR, min: LIMITS.hipIrMin, diff: [10, 16], target: 'Around 35° is typical.', means: 'Can come from tight deep hip muscles or simply the shape of your hip joint.', ex: ['hipSwitch', 'figure4'], weak: true })
  pair({ key: 'hipEr', part: 'in your % hip', move: 'outward rotation', l: get(hR[0], 'er'), r: get(hR[1], 'er'), ids: hR, min: LIMITS.hipErMin, diff: [10, 16], target: 'Around 35 to 40° is typical.', means: 'Can come from tight inner-thigh or front hip muscles, or the shape of your hip joint.', ex: ['hipSwitch', 'figure4'], weak: true })
  pair({ key: 'bend', part: 'to your %', move: 'side bend', l: get('sideBend', 'left'), r: get('sideBend', 'right'), ids: ['sideBend', 'sideBend'], min: LIMITS.bendMin, diff: LIMITS.bendDiff, target: `${LIMITS.bendMin[0]}° or more is the target.`, means: 'Stiffness on the opposite side of the trunk often limits this.', ex: ['sideStretch', 'openBook'] })
  pair({ key: 'neck', part: 'to your %', move: 'neck bend', l: get('neck', 'left'), r: get('neck', 'right'), ids: ['neck', 'neck'], min: LIMITS.neckMin, diff: LIMITS.neckDiff, target: 'Around 40° is typical.', means: 'Tight upper shoulder and neck muscles on the opposite side often limit this. The camera tends to under-read neck movement, so compare left with right more than the number itself.', ex: ['neckStretch', 'chinTuck'], weak: true })
  pair({ key: 'hipExt', part: 'at your % hip', move: 'backward leg movement', l: get('hipExtL', 'ext'), r: get('hipExtR', 'ext'), ids: ['hipExtL', 'hipExtR'], min: LIMITS.hipExtMin, target: `${LIMITS.hipExtMin[0]}° or more is the target.`, means: 'Often reflects tight hip flexors, common with long sitting, or weak buttock muscles. The range is small, so camera error matters more here.', ex: ['hipFlexor', 'bridge'], weak: true })

  pair({ key: 'armsOut', part: 'with your % arm', move: 'sideways reach', l: get('armsOut', 'left'), r: get('armsOut', 'right'), ids: ['armsOut', 'armsOut'], min: LIMITS.armsOutMin, diff: LIMITS.armsOutDiff, target: 'The camera reads this about 15° low, so 150° or more here is typical.',
    means: 'A stiff shoulder or upper back, or weak shoulder-blade muscles, can each limit this. Pain partway up is worth showing to a physiotherapist.', ex: ['wallAngel', 'wallSlide', 'bandRotation'] })
  const bl = get('handBack', 'left'), br = get('handBack', 'right')
  const backWhere = (v: number) => (v < 15 ? 'around your waist' : v < 42 ? 'your lower back' : v < 70 ? 'the middle of your back' : 'your shoulder blades')
  for (const [side, v] of [['left', bl], ['right', br]] as const) if (v !== undefined)
    add({ id: `handBack-${side}`, title: `Limited reach behind your back with your ${side} hand`, level: level(v, LIMITS.backMin), from: ['handBack'], seen: `Your ${side} hand reached ${backWhere(v)}.`,
      means: 'This combines inward rotation and backward movement of the shoulder, so tightness at the front or back of the shoulder can limit it. The camera can’t confirm your back was turned, so ignore this if you were facing it.', confidence: conf(['handBack'], true), exercises: ['towel', 'crossBody', 'bandRotation'] }, `Your ${side} hand reaches ${backWhere(v)}`)
  if (bl !== undefined && br !== undefined && !level(bl, LIMITS.backMin) && !level(br, LIMITS.backMin) && level(Math.abs(bl - br), LIMITS.backDiff))
    findings.push({ id: 'handBack-diff', title: `Your ${bl < br ? 'left' : 'right'} hand reaches less far up your back`, level: 'mild', from: ['handBack'], seen: `Left reached ${backWhere(bl)}, right reached ${backWhere(br)}.`, means: 'The hand you write with often reaches a little less. A big gap is worth working on.', confidence: 'Low certainty', exercises: ['towel', 'crossBody'] })

  const dl = get('lungeL', 'depth'), dr = get('lungeR', 'depth')
  for (const s of ['L', 'R'] as const) {
    const id = `lunge${s}` as CheckId, name = s === 'L' ? 'left' : 'right', d = get(id, 'depth'), t = get(id, 'trunk')
    if (d !== undefined) add({ id: `lungeDepth${s}`, title: `Shallow lunge with your ${name} leg in front`, level: level(d, LIMITS.lungeDepthMin), from: [id], seen: `Your front knee bent ${r0(d)}°. About 90° is a full lunge.`,
      means: 'Thigh strength, balance, and stiffness at the front of the back hip can all limit depth. So can simply being careful.', confidence: conf([id], true), exercises: ['splitSquat', 'hipFlexor'] }, `Good lunge depth, ${name} leg in front`)
    if (t !== undefined && level(t, LIMITS.lungeTrunk)) findings.push({ id: `lungeTrunk${s}`, title: `You tip forward in a lunge with your ${name} leg in front`, level: level(t, LIMITS.lungeTrunk)!, from: [id], seen: `Your trunk leaned ${r0(t)}° at the bottom.`,
      means: 'Often reflects tight hip flexors on the back leg, or trunk control.', confidence: conf([id]), exercises: ['hipFlexor', 'deadBug', 'splitSquat'] })
  }
  if (dl !== undefined && dr !== undefined && !level(dl, LIMITS.lungeDepthMin) && !level(dr, LIMITS.lungeDepthMin) && level(Math.abs(dl - dr), LIMITS.lungeDiff))
    findings.push({ id: 'lungeDiff', title: `Your lunge is shallower with your ${dl < dr ? 'left' : 'right'} leg in front`, level: 'mild', from: ['lungeL', 'lungeR'], seen: `The front knee bent ${r0(dl)}° on the left and ${r0(dr)}° on the right.`, means: 'A strength or confidence difference between legs can cause this.', confidence: 'Low certainty', exercises: ['splitSquat'] })

  for (const s of ['L', 'R'] as const) {
    const id = `slSquat${s}` as CheckId, name = s === 'L' ? 'left' : 'right', k = get(id, 'kneeIn'), w = get(id, 'sway')
    if (k !== undefined) add({ id: `slKnee${s}`, title: `Your ${name} knee drifts inward on one leg`, level: level(k, LIMITS.slKneeIn), from: [id], seen: `At the bottom, your knee was ${r0(k)}% of leg length inside your ankle.`,
      means: 'This often reflects hip strength or control. The camera tends to under-read it, so the real movement may be larger.', confidence: conf([id], true), exercises: ['miniSquat', 'clamshell', 'bandWalk'] }, `No clear inward drift of your ${name} knee on one leg`)
    if (w !== undefined && level(w, LIMITS.slSway)) findings.push({ id: `slSway${s}`, title: `You lean over your ${name} leg when you squat on it`, level: level(w, LIMITS.slSway)!, from: [id], seen: `Your trunk tipped ${r0(w)}° toward the standing side.`, means: 'Leaning over the standing leg makes the job easier for the hip, so it can be a sign the hip needs strength.', confidence: conf([id]), exercises: ['bandWalk', 'miniSquat', 'singleLeg'] })
  }

  const step = get('walk', 'step'), cad = get('walk', 'cadence'), wl = get('walk', 'lean'), gap = get('walk', 'uneven')
  const room = 'A small room can cause this too, because you keep slowing down to turn.'
  if (step !== undefined) add({ id: 'step', title: 'You take short steps', level: level(step, LIMITS.stepMin), from: ['walk'], seen: `Your steps were about ${r0(step)}% of your leg length. ${LIMITS.stepMin[0]}% or more is the target.`, means: `Tight hip flexors, weak hips or caution can shorten steps. ${room}`, confidence: conf(['walk'], true), exercises: ['hipFlexor', 'bridge', 'marching'] }, 'Good step length')
  if (cad !== undefined) add({ id: 'cadence', title: 'Your walking rhythm is slow', level: level(cad, LIMITS.cadenceMin), from: ['walk'], seen: `About ${r0(cad)} steps a minute. Around 100 to 120 is common outdoors.`, means: room, confidence: conf(['walk'], true), exercises: ['marching', 'singleLeg'] }, `Steady walking rhythm (${r0(cad)} steps a minute)`)
  if (wl !== undefined) add({ id: 'walkLean', title: 'You lean forward when you walk', level: level(wl, LIMITS.walkLean), from: ['walk'], seen: `Your trunk leaned ${r0(wl)}° forward.`, means: 'Often linked with tight hip flexors, looking down, or back stiffness.', confidence: conf(['walk']), exercises: ['hipFlexor', 'bridge', 'thoracic'] }, 'You walk upright')
  if (gap !== undefined) add({ id: 'uneven', title: 'Your steps look uneven', level: level(gap, LIMITS.stepUneven), from: ['walk'], seen: `Every other step was about ${r0(gap)}% shorter.`, means: 'Stiffness, weakness or guarding on either leg can cause uneven steps. From the side the camera can’t tell which leg it is. A new limp should be checked by a professional.', confidence: conf(['walk'], true), exercises: ['marching', 'stepDown', 'singleLeg'] }, 'Your steps look even')

  const hams = (['hamL', 'hamR'] as const).map(id => get(id, 'ext'))
  const tightHam = hams.some(v => v !== undefined && level(v, LIMITS.hamMin))
  ;(['hamL', 'hamR'] as const).forEach((id, i) => {
    const v = hams[i], name = i ? 'Right' : 'Left', leaned = (get(id, 'beyond') ?? 0) > 6
    if (v !== undefined) add({ id, title: `${name} hamstring looks tight`, level: level(v, LIMITS.hamMin), from: [id], seen: `Sitting tall, your knee stopped ${r0(180 - v)}° short of straight. Within ${180 - LIMITS.hamMin[0]}° is the target.`,
      means: leaned ? 'You got further by leaning back, which is a common way to make up for tight hamstrings.' : 'Tight hamstrings are the usual reason. A sensitive nerve can feel the same, especially with tingling or a pull below the knee. If so, see a physiotherapist rather than stretching harder.', confidence: conf([id]), exercises: ['hamStretch', 'hinge'] }, `${name} hamstring has good length`)
  })
  const fold = get('fold', 'fold')
  if (fold !== undefined) {
    const tips = 100 - fold - 20 // fingertips reach about 20% of leg length past the wrist
    const where = tips < 5 ? 'about your ankles' : tips < 25 ? 'your lower shins' : tips < 45 ? 'your upper shins' : 'your knees or above'
    add({ id: 'fold', title: 'Forward bend is limited', level: level(fold, LIMITS.foldMin), from: ['fold'], seen: `With straight knees, your fingertips reached ${where}.`,
      means: tightHam ? 'Your hamstring check was also short, so hamstrings are a likely reason.' : hams.some(v => v !== undefined) ? 'Your hamstrings did well sitting down, so stiffness in your back or hips is more likely.' : 'Hamstrings, hips or back can all limit this. The hamstring check would help tell them apart.',
      confidence: conf(['fold']), exercises: tightHam ? ['hamStretch', 'hinge'] : hams.some(v => v !== undefined) ? ['hinge'] : ['hinge', 'hamStretch'] }, 'Good forward bend')
  }

  const st = get('postureFront', 'shoulderTilt'), ht = get('postureFront', 'hipTilt')
  if (st !== undefined && ht !== undefined) {
    // If shoulders and hips slope the same way by the same amount, the camera is the likelier culprit.
    const crooked = Math.abs(st) > 2 && Math.abs(st - ht) < 1.5
    const note = crooked ? 'Your shoulders and hips slope equally, so the camera itself may be tilted. Level it and repeat before reading into this.' : 'Small differences are normal and often harmless. This matters mainly if that side also feels stiff or sore.'
    add({ id: 'shoulders', title: `${LR(st) === 'left' ? 'Left' : 'Right'} shoulder sits higher`, level: level(Math.abs(st), LIMITS.shoulderTilt), from: ['postureFront'], seen: `Shoulder line sloped ${Math.abs(st).toFixed(1)}°.`, means: note, confidence: conf(['postureFront'], crooked), exercises: crooked ? [] : ['wallAngel', 'wallSlide', 'thoracic'] }, 'Your shoulders are level')
    add({ id: 'hips', title: `${LR(ht) === 'left' ? 'Left' : 'Right'} hip sits higher`, level: level(Math.abs(ht), LIMITS.hipTilt), from: ['postureFront'], seen: `Hip line sloped ${Math.abs(ht).toFixed(1)}°.`, means: note, confidence: conf(['postureFront'], true), exercises: crooked ? [] : ['clamshell', 'singleLeg'] }, 'Your hips are level')
  }
  const head = get('postureSide', 'headForward')
  if (head !== undefined) add({ id: 'head', title: 'Your head sits forward', level: level(head, LIMITS.headForward), from: ['postureSide'], seen: `Your ear was ${r0(head)}° in front of your shoulder.`,
    means: 'Common with long screen time. It is not harmful by itself, but strengthening and moving more can ease stiffness.', confidence: conf(['postureSide']), exercises: ['chinTuck', 'thoracic'] }, 'Your head sits well over your shoulders')

  for (const s of ['L', 'R'] as const) {
    const id = `balance${s}` as CheckId, name = s === 'L' ? 'left' : 'right', h = get(id, 'hold'), d = get(id, 'hipDrop')
    if (h !== undefined) add({ id, title: `Balance on your ${name} leg is short`, level: level(h, LIMITS.holdMin), from: [id], seen: `You held ${r0(h)} of ${HOLD_S} seconds.`, means: 'Ankle control, hip strength and plain practice all matter here.', confidence: conf([id]), exercises: ['singleLeg', 'stepDown'] }, `Steady on your ${name} leg for ${HOLD_S} s`)
    if (d !== undefined && level(d, LIMITS.hipDrop)) findings.push({ id: `drop${s}`, title: `Your hip drops when you stand on your ${name} leg`, level: level(d, LIMITS.hipDrop)!, from: [id], seen: `The lifted side dropped ${r0(d)}°.`, means: 'This can reflect hip strength on the standing side. Hip points are hard for a camera to place, so treat it as a hint.', confidence: 'Low certainty', exercises: ['clamshell', 'bandWalk', 'singleLeg'] })
  }

  const rank = (f: Finding) => (f.level === 'clear' ? 2 : 1) * (f.confidence === 'Good reading' ? 1 : f.confidence === 'Fair reading' ? 0.8 : 0.4)
  findings.sort((a, b) => rank(b) - rank(a))

  const hurt = results.filter(r => r.hurt).map(r => r.id)
  const avoid = new Set(hurt.flatMap(h => HURT_AREAS[h]))
  // Left and right versions of a problem count once. Each pick lowers the value of problems it already helps,
  // so a short plan covers the main problems instead of piling onto one joint.
  const need = new Map<string, { worth: number; f: Finding }>()
  for (const f of findings) { const g = groupOf(f); if (!need.has(g)) need.set(g, { worth: rank(f), f }) }
  const plan: Report['plan'] = []
  const open = new Set((Object.keys(EXERCISES) as ExerciseId[]).filter(x => !EXERCISES[x].areas.some(a => avoid.has(a))))
  while (plan.length < 6) {
    let top: { id: ExerciseId; n: number; helps: { worth: number; f: Finding }[] } | null = null
    for (const id of open) {
      const helps = [...need.values()].filter(x => x.f.exercises.includes(id))
      // When two would help about equally, the one the camera can coach is worth more.
      const n = helps.reduce((t, x) => t + x.worth * (1 - x.f.exercises.indexOf(id) * 0.25), 0) * (isCoached(id) ? 1.4 : 1)
      if (n > (top?.n ?? 0)) top = { id, n, helps }
    }
    if (!top) break
    plan.push({ id: top.id, why: top.helps.reduce((m, x) => (x.worth > m.worth ? x : m)).f.title })
    top.helps.forEach(x => { x.worth *= 0.3 })
    open.delete(top.id)
  }

  const numbers: Record<string, number> = {}
  for (const r of results) if (usable(r.id)) for (const [k, m] of Object.entries(r.measures)) if (!(r.id.startsWith('ankle') && heelUp(r.id))) numbers[`${r.id}.${k}`] = m.value
  return { findings, fine, unsure: results.filter(r => !r.hurt && (r.quality === 'poor' || r.note)).map(r => ({ id: r.id, why: r.note ?? 'Tracking was too patchy to trust.' })), hurt, plan, numbers }
}
export const checkName = (id: CheckId) => checkById(id).name
