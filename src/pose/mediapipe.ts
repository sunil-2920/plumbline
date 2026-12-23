import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Frame, PoseSource } from './types'

/** Full address of a file in public/, wherever the app is hosted. */
const asset = (path: string) => new URL(import.meta.env.BASE_URL + path, document.baseURI).href

export async function createMediaPipeSource(): Promise<PoseSource> {
  const files = await FilesetResolver.forVisionTasks(asset('wasm'))
  const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: asset('models/pose_landmarker_full.task'), delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  })
  const lm = await make('GPU').catch(() => make('CPU'))
  let last = -1
  return {
    detect(video, t): Frame | null {
      const w = video.videoWidth, h = video.videoHeight
      if (!w || !h) return null
      const ts = Math.max(last + 1, Math.round(t)) // MediaPipe rejects timestamps that do not increase
      last = ts
      const pose = lm.detectForVideo(video, ts).landmarks[0]
      return pose ? { t, w, h, pts: pose.map(p => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 0 })) } : null
    },
    close: () => lm.close(),
  }
}
