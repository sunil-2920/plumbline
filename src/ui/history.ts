export interface Visit { date: string; numbers: Record<string, number> }
/** Saved data keeps the app's first name, Plumbline, so that renaming it lost nobody's results. */
const KEY = 'plumbline.history'
export function visits(): Visit[] { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
export function saveVisits(v: Visit[]) { try { localStorage.setItem(KEY, JSON.stringify(v.slice(-20))) } catch { /* private browsing: results still show, they just aren't kept */ } }
export const clearVisits = () => { try { localStorage.removeItem(KEY) } catch { /* nothing stored */ } }

/** The numbers worth comparing between visits. */
export const TRACKED: { key: string; name: string; unit: string; better: 1 | -1 }[] = [
  { key: 'ankleL.shin', name: 'Left ankle bend', unit: '°', better: 1 }, { key: 'ankleR.shin', name: 'Right ankle bend', unit: '°', better: 1 },
  { key: 'squatSide.trunk', name: 'Squat forward lean', unit: '°', better: -1 },
  { key: 'overhead.arm', name: 'Overhead reach', unit: '°', better: 1 }, { key: 'postureSide.headForward', name: 'Head forward', unit: '°', better: -1 },
  { key: 'shoulderRotL.er', name: 'Left shoulder, outward', unit: '°', better: 1 }, { key: 'shoulderRotR.er', name: 'Right shoulder, outward', unit: '°', better: 1 },
  { key: 'shoulderRotL.ir', name: 'Left shoulder, inward', unit: '°', better: 1 }, { key: 'shoulderRotR.ir', name: 'Right shoulder, inward', unit: '°', better: 1 },
  { key: 'hamL.ext', name: 'Left knee straightening', unit: '°', better: 1 }, { key: 'hamR.ext', name: 'Right knee straightening', unit: '°', better: 1 },
  { key: 'hipRotL.ir', name: 'Left hip, inward', unit: '°', better: 1 }, { key: 'hipRotR.ir', name: 'Right hip, inward', unit: '°', better: 1 },
  { key: 'hipRotL.er', name: 'Left hip, outward', unit: '°', better: 1 }, { key: 'hipRotR.er', name: 'Right hip, outward', unit: '°', better: 1 },
  { key: 'hipExtL.ext', name: 'Left leg back', unit: '°', better: 1 }, { key: 'hipExtR.ext', name: 'Right leg back', unit: '°', better: 1 },
  { key: 'sideBend.left', name: 'Side bend, left', unit: '°', better: 1 }, { key: 'sideBend.right', name: 'Side bend, right', unit: '°', better: 1 },
  { key: 'neck.left', name: 'Neck bend, left', unit: '°', better: 1 }, { key: 'neck.right', name: 'Neck bend, right', unit: '°', better: 1 },
  { key: 'armsOut.left', name: 'Left arm out and up', unit: '°', better: 1 }, { key: 'armsOut.right', name: 'Right arm out and up', unit: '°', better: 1 },
  { key: 'handBack.left', name: 'Left hand up the back', unit: '%', better: 1 }, { key: 'handBack.right', name: 'Right hand up the back', unit: '%', better: 1 },
  { key: 'lungeL.depth', name: 'Lunge depth, left in front', unit: '°', better: 1 }, { key: 'lungeR.depth', name: 'Lunge depth, right in front', unit: '°', better: 1 },
  { key: 'slSquatL.kneeIn', name: 'Left knee inward, one leg', unit: '%', better: -1 }, { key: 'slSquatR.kneeIn', name: 'Right knee inward, one leg', unit: '%', better: -1 },
  { key: 'walk.step', name: 'Step length, of leg length', unit: '%', better: 1 }, { key: 'walk.cadence', name: 'Steps a minute', unit: '', better: 1 },
  { key: 'balanceL.hold', name: 'Left balance', unit: ' s', better: 1 }, { key: 'balanceR.hold', name: 'Right balance', unit: ' s', better: 1 },
]
