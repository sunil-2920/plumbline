import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { checkById, type CheckId } from '../analysis/checks'
import { CheckRunner } from '../analysis/runner'
import { FrameSmoother } from '../pose/oneEuro'
import { simulate, STIFF } from '../sim/body'
import { ReportView } from './ReportView'

const play = (id: CheckId) => {
  const run = new CheckRunner(checkById(id), 300), sm = new FrameSmoother()
  for (let t = 1, go = 0; t < 90000; t += 33) {
    const s = run.update(t, sm.next(run.prepare({ ...simulate(id, go ? (t - go) / 1000 : -1, STIFF, 1280, 720, 2), t })))
    if (s.phase === 'record' && !go) go = t + 400
    if (s.phase === 'done') break
  }
  return run.result()
}

it('shows walking, lunge, single-leg and shoulder results on the report page', () => {
  const ids: CheckId[] = ['walk', 'lungeL', 'lungeR', 'slSquatL', 'slSquatR', 'armsOut', 'handBack']
  const text = renderToStaticMarkup(<ReportView unsteady={false} onDaily={() => {}} hasDaily={false} results={ids.map(play)} onCoach={() => {}} onRedo={() => {}} onHome={() => {}} />).replace(/<[^>]+>/g, '\n')
  for (const t of ['You take short steps', 'Your steps look uneven', 'You lean forward when you walk', 'Shallow lunge with your left leg in front', 'Your left knee drifts inward on one leg', 'Limited sideways reach with your left arm', 'Limited reach behind your back with your right hand', 'Your starting plan', 'Not checked', 'Coach me', 'Steps a minute']) expect(text).toContain(t)
  expect(text).not.toMatch(/undefined|NaN/)
})
