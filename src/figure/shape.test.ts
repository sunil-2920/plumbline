import { expect, it } from 'vitest'
import { COACHED } from '../coach/coach'
import { simulateExercise } from '../coach/sim'
import { HEALTHY } from '../sim/body'
import type { CoachId } from '../workout/moves'
import { boneMatrices } from './pose'
import { buildBody } from './shape'

it('builds a closed body quickly enough, small enough for 16-bit indices', () => {
  const m = buildBody(), n = m.pos.length / 3
  expect(n).toBeGreaterThan(5000); expect(n).toBeLessThan(65000); expect(m.index.length).toBeGreaterThan(n * 5)
  const edges = new Map<number, number>()
  for (let i = 0; i < m.index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = m.index[i + a], q = m.index[i + b], k = Math.min(p, q) * 65536 + Math.max(p, q); edges.set(k, (edges.get(k) ?? 0) + 1) }
  expect([...edges.values()].filter(c => c % 2).length).toBe(0)
  for (let i = 0; i < m.weight.length; i += 4) expect(m.weight[i] + m.weight[i + 1] + m.weight[i + 2] + m.weight[i + 3]).toBeCloseTo(1, 4)
})
it('every exercise gives finite bones all the way through', () => {
  for (const id of Object.keys(COACHED) as CoachId[]) for (const side of ['L', 'R'] as const) for (let t = -1; t < 9; t += 0.1) expect(boneMatrices(simulateExercise(id, side, t, HEALTHY).world).every(Number.isFinite), `${id} ${t}`).toBe(true)
})
