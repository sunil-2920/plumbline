import { CHECKS, type CheckId } from '../analysis/checks'
import { SIM } from './camera'
import { GROUPS } from './groups'
import type { Visit } from './history'
import { LOWER, Scan, UPPER, WHOLE } from './Stage'

export const idsFor = (picked: string[], unsteady: boolean): CheckId[] => CHECKS.map(c => c.id).filter(id => GROUPS.some(g => !(unsteady && g.oneLeg) && picked.includes(g.name) && g.ids.includes(id)))
export const mins = (names: string[], unsteady: boolean) => Math.max(1, Math.round(idsFor(names, unsteady).length * 0.5))
const SETS = ([['Full body', undefined, 'Best the first time'], ['Upper body', 'upper', 'Neck, shoulders and spine'], ['Lower body', 'lower', 'Hips, knees, ankles and balance']] as const).map(([name, r, what]) => ({ name, what, names: GROUPS.filter(g => !r || g.region.includes(r)).map(g => g.name) }))

export function CheckPage({ picked, unsteady, past, hasReport, onPick, onStart }: { picked: string[]; unsteady: boolean; past: Visit[]; hasReport: boolean; onPick: (names: string[]) => void; onStart: () => void }) {
  const ids = idsFor(picked, unsteady), same = (n: string[]) => n.length === picked.length && n.every(x => picked.includes(x))
  const set = SETS.find(x => same(x.names)), lit = set?.name === 'Upper body' ? UPPER : set?.name === 'Lower body' ? LOWER : set ? WHOLE : []
  return <main className="page checkpage"><h1>Body check</h1>
    <div className="split"><section>
      <div className="stagebox sky feature"><Scan over={lit} label="A 3D person turning, with the areas you’ll check lighting up" />
        <div className="cap"><h2>{set?.name ?? 'Your own mix'}</h2><p>{set?.what ?? `${ids.length} checks`}. A voice guides you, then you see what looks stiff or uneven and get exercises for it.</p></div></div>
      <div className="seg" role="group" aria-label="What to check">{SETS.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}>{s.name.replace(' body', '')}<small>{mins(s.names, unsteady)} min</small></button>)}</div>
      <div className="dock"><button className="primary go" disabled={!ids.length} onClick={onStart}>{!ids.length ? 'Pick at least one check' : `${SIM ? 'Start simulation' : 'Start the check'}, about ${mins(picked, unsteady)} min`}</button></div>
      <details className="fold"><summary>Choose checks one by one</summary><fieldset className="grid">{GROUPS.filter(g => !(unsteady && g.oneLeg)).map(g => <label key={g.name}><input type="checkbox" checked={picked.includes(g.name)} onChange={() => onPick(picked.includes(g.name) ? picked.filter(x => x !== g.name) : [...picked, g.name])} /><span>{g.name}<small>{g.what}</small></span></label>)}</fieldset></details>
      {(past.length > 0 || hasReport) && <p>{past.length > 0 && `Last check: ${new Date(past.at(-1)!.date).toLocaleDateString()}. `}{hasReport ? <a href="#/report">See the full report</a> : <a href="#/progress">See what changed</a>}</p>}</section>
      <aside className="tile"><h2>Set up your space</h2>
        <ul><li>Stand your device upright and level, around hip height.</li><li>Stand 2 to 3 metres back so your whole body shows.</li>{ids.some(i => /^(ham|hipRot|balance|hipExt|lunge|slSquat)/.test(i)) && <li>Keep a sturdy chair nearby, to sit on and to hold.</li>}<li>Wear fitted clothes, with light in front of you.</li><li>Turn your sound up, so you can listen instead of looking.</li></ul></aside></div></main>
}
