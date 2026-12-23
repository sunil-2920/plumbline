import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Frame, PoseSource, TrackerMode } from './types'

/** Full address of a file in public/, wherever the app is hosted. */
const asset = (path: string) => new URL(import.meta.env.BASE_URL + path, document.baseURI).href
/** The tracker shrinks every picture to about 256 pixels, so a larger one only costs a phone time. */
const LONG_SIDE = 640

export async function createMediaPipeSource(want: TrackerMode = 'GPU'): Promise<PoseSource> {
  const files = await FilesetResolver.forVisionTasks(asset('wasm'))
  const make = (delegate: TrackerMode) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: asset('models/pose_landmarker_full.task'), delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  })
  let mode = want
  const lm = await make(want).catch(() => { mode = 'CPU'; return make('CPU') })
  // Phones store camera pictures sideways and mark them as turned. A canvas holds them upright.
  const picture = document.createElement('canvas'), ctx = picture.getContext('2d')!
  let last = -1, ms = 0, count = 0
  return {
    get mode() { return mode }, get ms() { return ms }, get count() { return count }, picture,
    detect(video, t): Frame | null {
      const w = video.videoWidth, h = video.videoHeight
      if (!w || !h) return null
      const k = Math.min(1, LONG_SIDE / Math.max(w, h)), pw = Math.round(w * k), ph = Math.round(h * k), began = performance.now()
      if (picture.width !== pw || picture.height !== ph) { picture.width = pw; picture.height = ph }
      ctx.drawImage(video, 0, 0, pw, ph)
      const ts = Math.max(last + 1, Math.round(t)) // MediaPipe rejects timestamps that do not increase
      last = ts
      const pose = lm.detectForVideo(picture, ts).landmarks[0], took = performance.now() - began
      // The first pictures are slow while the tracker warms up, so they are left out of the average.
      if (++count > 3) ms = ms ? ms + 0.1 * (took - ms) : took
      return pose ? { t, w, h, pts: pose.map(p => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 0 })) } : null
    },
    close: () => lm.close(),
  }
}
