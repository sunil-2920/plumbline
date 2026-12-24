import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { buildReport } from '../analysis/findings'
import type { CheckResult } from '../analysis/runner'
import { COACHED, makeCoach, type SetSummary } from '../coach/coach'
import { ALL, followUp, idsFor, mins, QUICK } from './groups'
import { SetReview, wentWell } from './SetReview'

const one = (o: Partial<SetSummary>) => ({ side: '', sum: { mode: 'reps' as const, done: 0, missed: 0, target: 8, tips: [], ...o } })
const tip = [{ id: 'trunk', tip: 'Keep your chest up.', cue: 'Chest up', count: 3 }]
const read = (id: CheckResult['id'], k: Record<string, number>): CheckResult => ({ id, quality: 'good', measures: Object.fromEntries(Object.entries(k).map(([n, value]) => [n, { value, sd: 1, n: 3 }])) })

describe('the two checks', () => {
  it('quick is ten movements without a chair, complete is all of them', () => {
    const q = idsFor(QUICK, false)
    expect(q).toHaveLength(10); expect(q.some(i => /^(ham|hipRot)/.test(i))).toBe(false); expect(mins(QUICK, false)).toBe(5)
    expect(idsFor(ALL, false)).toHaveLength(27); expect(mins(ALL, false)).toBe(14); expect(idsFor(QUICK, true)).toHaveLength(8)
  })
  const lean = read('squatSide', { trunk: 60 }), low = read('fold', { fold: 20 })
  it('suggests only what would explain a finding, and says what was left out', () => {
    const f = followUp(buildReport([lean, low]), idsFor(QUICK, false), false)
    expect(f.next.map(x => x.name).sort()).toEqual(['Ankle bend', 'Hamstrings']); expect(f.left).toContain('Walking'); expect(f.left).not.toContain('Squat')
    expect(followUp(buildReport([lean]), idsFor(ALL, false), false)).toEqual({ left: [], next: [] })
  })
  it('never suggests a sore area, or one-leg checks for unsteady people', () => {
    const hurt: CheckResult = { id: 'fold', measures: {}, quality: 'poor', hurt: true }
    expect(followUp(buildReport([lean, low, { ...hurt, id: 'balanceL' }]), idsFor(QUICK, false), false).next).toEqual([])
    expect(followUp(buildReport([read('squatFront', { kneeInL: 30, kneeInR: 30 })]), idsFor(QUICK, true), true).next.map(x => x.name)).toEqual(['Ankle bend'])
  })
})
describe('the result of a set', () => {
  const show = (sets: ReturnType<typeof one>[], now = 1) => renderToStaticMarkup(<SetReview sets={sets} now={now} />)
  it('shows attempts as well as good repetitions', () => { expect(show([one({ done: 2, missed: 4, tips: tip })])).toContain('6 tried, 2 counted'); expect(show([one({ missed: 5, tips: tip })])).toContain('5 tried. Now'); expect(show([one({ done: 8 })])).toContain('Good form') })
  it('offers something easier when the retry fails too', () => { const h = renderToStaticMarkup(<SetReview stuck now={1} sets={[one({ missed: 5, tips: tip, easier: 'Squat to a chair.' })]} />); expect(h).toContain('make it easier'); expect(h.match(/Squat to a chair/g)).toHaveLength(1) })
  it('praises only what happened', () => {
    expect(show([one({ missed: 5, tips: tip })])).not.toContain('Went well')
    expect(wentWell([one({ done: 3 })], [one({ done: 2, missed: 6 })])).toBe('Better: 3 of 3 counted, up from 2 of 8.')
    expect(wentWell([one({ done: 1, missed: 5 })], [one({ done: 2, missed: 6 })])).toBeUndefined()
  })
  it('says which side did well', () => {
    const a = one({ done: 3, well: 'You kept your trunk upright every time.' }), b = one({ done: 3, well: '3 repetitions had good form.' })
    expect(wentWell([{ ...a, side: 'left' }, { ...b, side: 'right' }])).toBe('Left side: you kept your trunk upright every time.'); expect(wentWell([{ ...a, side: 'left' }, { ...a, side: 'right' }])).toBe('You kept your trunk upright every time.')
  })
  it('mentions using less weight only when there is one', () => {
    for (const id of Object.keys(COACHED) as (keyof typeof COACHED)[]) for (const f of COACHED[id]!.faults) expect(f.tip.replace(/\{[^}]*\}/g, ''), `${id} ${f.id}`).not.toMatch(/[{}]|less weight|lighter weight/)
    expect(makeCoach('squat', 'L').check.say).not.toMatch(/weight/)
  })
})
