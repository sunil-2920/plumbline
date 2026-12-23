/** A body point in image pixels. y grows downward. v is visibility, 0..1. */
export interface Pt { x: number; y: number; v: number }
/** One tracked body. Always 33 points in MediaPipe order, unmirrored. */
export interface Frame { t: number; w: number; h: number; pts: Pt[] }

export const LM = {
  nose: 0, eyeL: 2, eyeR: 5, earL: 7, earR: 8,
  shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28,
  heelL: 29, heelR: 30, toeL: 31, toeR: 32,
} as const

/** Checks filmed from the front. Every other check is filmed side-on. */
export const isFrontView = (id: string) => /Front$|^balance|^hipRot|^sideBend$|^neck$|^armsOut$|^handBack$|^slSquat|^press$/.test(id)
/** Done lying along the picture instead of standing up in it. */
export const isFloor = (id: string) => id === 'pushup' || id === 'plank'

export type Side = 'L' | 'R'
export const sideName = (s: Side) => (s === 'L' ? 'left' : 'right')

export function sidePts(f: Frame, s: Side) {
  const p = (n: 'ear' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'heel' | 'toe') =>
    f.pts[LM[`${n}${s}` as keyof typeof LM]]
  return { ear: p('ear'), shoulder: p('shoulder'), elbow: p('elbow'), wrist: p('wrist'), hip: p('hip'), knee: p('knee'), ankle: p('ankle'), heel: p('heel'), toe: p('toe') }
}

/** Anything that can turn a camera picture into a body. Swap the tracker by writing another one of these. */
/** Where the tracker runs: the graphics chip, or the main processor. */
export type TrackerMode = 'GPU' | 'CPU'
export interface PoseSource {
  readonly mode: TrackerMode
  /** Usual time for one picture, and how many were tracked. */
  readonly ms: number
  readonly count: number
  /** The picture the latest result belongs to. */
  readonly picture: HTMLCanvasElement
  detect(video: HTMLVideoElement, t: number): Frame | null
  close(): void
}
