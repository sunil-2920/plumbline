// Serves MediaPipe's runtime from this app instead of a third-party CDN.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
const from = 'node_modules/@mediapipe/tasks-vision/wasm'
rmSync('public/wasm', { recursive: true, force: true })
mkdirSync('public/wasm', { recursive: true })
for (const f of readdirSync(from)) if (f.startsWith('vision_')) cpSync(`${from}/${f}`, `public/wasm/${f}`)
