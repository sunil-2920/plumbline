import { CHECKS, type CheckId } from '../analysis/checks'
import { HURT_AREAS, type Report } from '../analysis/findings'

export type Region = 'upper' | 'lower'
export const GROUPS: { name: string; what: string; ids: CheckId[]; region: Region[]; oneLeg?: boolean }[] = [
  { name: 'Standing', what: 'Shoulder, hip and head position', ids: ['postureFront', 'postureSide'], region: ['upper', 'lower'] },
  { name: 'Squat', what: 'Knees, trunk, heels and weight shift', ids: ['squatFront', 'squatSide'], region: ['lower'] },
  { name: 'Walking', what: 'Step length, evenness, rhythm and lean', ids: ['walk'], region: ['lower'] },
  { name: 'Lunge', what: 'Depth, trunk and left/right difference', ids: ['lungeL', 'lungeR'], region: ['lower'] },
  { name: 'Single-leg squat', what: 'Knee, hip and trunk control', ids: ['slSquatL', 'slSquatR'], region: ['lower'], oneLeg: true },
  { name: 'Overhead reach', what: 'Shoulders and upper back', ids: ['overhead'], region: ['upper'] },
  { name: 'Shoulder rotation', what: 'Outward and inward turn, both sides', ids: ['shoulderRotL', 'shoulderRotR'], region: ['upper'] },
  { name: 'Arms out and up', what: 'Sideways reach, both arms together', ids: ['armsOut'], region: ['upper'] },
  { name: 'Behind the back', what: 'How far each hand reaches up your spine', ids: ['handBack'], region: ['upper'] },
  { name: 'Neck', what: 'Side bend, both ways', ids: ['neck'], region: ['upper'] },
  { name: 'Spine', what: 'Side bend and forward bend', ids: ['sideBend', 'fold'], region: ['upper', 'lower'] },
  { name: 'Hamstrings', what: 'Knee straightening, on a chair', ids: ['hamL', 'hamR'], region: ['lower'] },
  { name: 'Hip rotation', what: 'Outward and inward turn, on a chair', ids: ['hipRotL', 'hipRotR'], region: ['lower'] },
  { name: 'Front of hips', what: 'Hip flexor tightness, both sides', ids: ['hipExtL', 'hipExtR'], region: ['lower'], oneLeg: true },
  { name: 'Ankle bend', what: 'Calf and ankle stiffness, both sides', ids: ['ankleL', 'ankleR'], region: ['lower'] },
  { name: 'Balance', what: 'Single-leg control, both sides', ids: ['balanceL', 'balanceR'], region: ['lower'], oneLeg: true },
]

export const idsFor = (picked: string[], unsteady: boolean): CheckId[] => CHECKS.map(c => c.id).filter(id => GROUPS.some(g => !(unsteady && g.oneLeg) && picked.includes(g.name) && g.ids.includes(id)))
export const mins = (names: string[], unsteady: boolean) => Math.max(1, Math.round(idsFor(names, unsteady).length * 0.5))

/** The whole body in a few simple movements, with no chair. */
export const QUICK = ['Standing', 'Squat', 'Overhead reach', 'Arms out and up', 'Spine', 'Balance']
export const ALL = GROUPS.map(g => g.name)

/** Which other checks would help explain a finding, most useful first. */
const EXPLAINS: [RegExp, string[]][] = [
  [/^(trunk|heel)$/, ['Ankle bend']], [/^knees$/, ['Single-leg squat', 'Ankle bend']], [/^shift$/, ['Lunge', 'Ankle bend']],
  [/^(arm|arch)$/, ['Shoulder rotation']], [/^armsOut/, ['Shoulder rotation', 'Behind the back']],
  [/^fold$/, ['Hamstrings']], [/^head$/, ['Neck']], [/^(balance|drop)/, ['Ankle bend', 'Single-leg squat']],
]
/** What the checks so far left out, and the few of those worth doing next because of what was found. */
export function followUp(r: Report, did: CheckId[], unsteady: boolean) {
  const left = GROUPS.filter(g => !g.ids.some(i => did.includes(i))), sore = new Set(r.hurt.flatMap(h => HURT_AREAS[h]))
  const fit = left.filter(g => !(unsteady && g.oneLeg) && !g.ids.some(i => HURT_AREAS[i].some(a => sore.has(a))))
  const next = new Map<string, { name: string; ids: CheckId[]; why: string }>()
  for (const f of r.findings) for (const [id, names] of EXPLAINS) if (id.test(f.id)) for (const n of names) {
    const g = fit.find(x => x.name === n)
    if (g && !next.has(n) && next.size < 3) next.set(n, { name: n, ids: g.ids, why: f.title })
  }
  return { left: left.map(g => g.name), next: [...next.values()] }
}
