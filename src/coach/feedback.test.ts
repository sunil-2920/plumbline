import { expect, it } from 'vitest'
import { feedback, tracer, WRONG } from './feedback'

const sum = { mode: 'reps' as const, done: 3, missed: 2, target: 8, tips: [{ id: 'lean', tip: 'Chest up', cue: 'Chest up', count: 2 }] }
it('notes each thing the app said once, timed from the start of the set', () => {
  const t = tracer()
  t.add(1000, false, true, 'Step back'); t.add(1100, false, true, 'Step back'); t.add(3000, true, true); t.add(5000, true, false, '1'); t.add(5100, true, true); t.add(9000, true, true, 'Not counted. Chest up')
  expect(t.done('A', '640x480')).toMatchObject({ said: [{ at: -2, text: 'Step back' }, { at: 2, text: '1' }, { at: 6, text: 'Not counted. Chest up' }], seconds: 6, seen: 83, rate: 1 })
})
it('copes with a set that never began', () => { expect(tracer().done('B', '')).toEqual({ said: [], seconds: 0, seen: 0, rate: 0, mode: 'B', picture: '' }) })
it('writes a report that can be read before it is sent', () => {
  const t = tracer(); t.add(1, true, true, '1')
  const text = feedback({ name: 'Squat', what: WRONG[0], note: ' I only knelt ', sets: [{ side: 'left', sum, trace: t.done('A', '640x480') }], device: 'Test phone', version: '2026-01-01' })
  for (const s of ['it counted a bad one', 'Exercise: Squat', 'What happened: I only knelt\n', 'left side: 3 counted, 2 not counted, target 8', 'lean 2', '[0 s] 1', 'mode A', 'Device: Test phone', '2026-01-01']) expect(text).toContain(s)
  expect(text).not.toMatch(/undefined|NaN/)
})
