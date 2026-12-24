import type { CheckId } from '../analysis/checks'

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
