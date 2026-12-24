import { describe, expect, it } from 'vitest'
import { LM } from '../pose/types'
import { COACHED } from '../coach/coach'
import { simulateExercise } from '../coach/sim'
import { HEALTHY } from '../sim/body'
import type { CoachId } from '../workout/moves'
import { INFO } from '../workout/moves'
import { DEMOS, demoScene, SPINE } from './demos'
import { boneMatrices } from './pose'
import { buildBody, sub, type V } from './shape'

it('builds a closed body quickly enough, small enough for 16-bit indices', () => {
  const m = buildBody(), n = m.pos.length / 3
  expect(n).toBeGreaterThan(5000); expect(n).toBeLessThan(65000); expect(m.index.length).toBeGreaterThan(n * 5)
  const edges = new Map<number, number>()
  for (let i = 0; i < m.index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = m.index[i + a], q = m.index[i + b], k = Math.min(p, q) * 65536 + Math.max(p, q); edges.set(k, (edges.get(k) ?? 0) + 1) }
  expect([...edges.values()].filter(c => c % 2).length).toBe(0)
  for (let i = 0; i < m.weight.length; i += 4) expect(m.weight[i] + m.weight[i + 1] + m.weight[i + 2] + m.weight[i + 3]).toBeCloseTo(1, 4)
})
it('every exercise has a demonstration, coached or posed by hand', () => { for (const id of Object.keys(INFO) as CoachId[]) expect(Number(id in COACHED) + Number(id in DEMOS), id).toBe(1) })
describe('hand-made demonstrations', () => {
  for (const id of Object.keys(DEMOS) as (keyof typeof DEMOS)[]) it(`${id} keeps its bones, stays above the floor and moves smoothly`, () => {
    const s = demoScene(id), len = (a: V, b: V) => Math.hypot(...sub(a, b)), N = 240
    let was = s.world(s.loop - s.loop / N), most = 0
    for (let i = 0; i < N; i++) {
      const w = s.world(s.loop * i / N), p = (n: keyof typeof LM) => w[LM[n]]
      expect(boneMatrices(w).every(Number.isFinite)).toBe(true)
      for (const k of ['L', 'R'] as const) {
        expect(len(p(`shoulder${k}`), p(`elbow${k}`))).toBeCloseTo(0.28, 3); expect(len(p(`elbow${k}`), p(`wrist${k}`))).toBeCloseTo(0.25, 3)
        expect(len(p(`hip${k}`), p(`knee${k}`))).toBeCloseTo(0.42, 3); expect(len(p(`knee${k}`), p(`ankle${k}`))).toBeCloseTo(0.42, 3)
        for (const j of ['elbow', 'wrist', 'knee', 'ankle'] as const) expect(p(`${j}${k}`)[1], `${j}${k} at ${i}`).toBeGreaterThan(0.025)
      }
      most = Math.max(most, ...w.slice(0, SPINE).map((q, j) => len(q, was[j]) / (s.loop / N))); was = w
    }
    expect(most).toBeLessThan(2.2) // metres a second: nothing jumps, even where the loop starts again
  })
})
it('every exercise gives finite bones all the way through', () => {
  for (const id of Object.keys(COACHED) as CoachId[]) for (const side of ['L', 'R'] as const) for (let t = -1; t < 9; t += 0.1) expect(boneMatrices(simulateExercise(id, side, t, HEALTHY).world).every(Number.isFinite), `${id} ${t}`).toBe(true)
})
