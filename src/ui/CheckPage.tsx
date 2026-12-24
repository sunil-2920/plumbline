import { CHECKS, type CheckId } from '../analysis/checks'
import { SIM } from './camera'
import { Figure } from './Figure'
import { GROUPS } from './groups'
import type { Visit } from './history'

export const idsFor = (picked: string[], unsteady: boolean): CheckId[] => CHECKS.map(c => c.id).filter(id => GROUPS.some(g => !(unsteady && g.oneLeg) && picked.includes(g.name) && g.ids.includes(id)))
const mins = (names: string[], unsteady: boolean) => Math.max(1, Math.round(idsFor(names, unsteady).length * 0.5))
const SETS = ([['Full body', undefined, 'Best the first time'], ['Upper body', 'upper', 'Neck, shoulders and spine'], ['Lower body', 'lower', 'Hips, knees, ankles and balance']] as const).map(([name, r, what]) => ({ name, what, names: GROUPS.filter(g => !r || g.region.includes(r)).map(g => g.name) }))

export function CheckPage({ picked, unsteady, past, hasReport, onPick, onStart }: { picked: string[]; unsteady: boolean; past: Visit[]; hasReport: boolean; onPick: (names: string[]) => void; onStart: () => void }) {
  const ids = idsFor(picked, unsteady), same = (n: string[]) => n.length === picked.length && n.every(x => picked.includes(x))
  return <main className="page"><h1>Check how you move</h1>
    <p className="lede">A voice guides you through simple movements. At the end you see what looks stiff or uneven, and get exercises for it.</p>
    <div className="split"><section>
      <div className="choices" role="group" aria-label="What to check">{SETS.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}><b>{s.name}</b><span>{s.what}</span><span>About {mins(s.names, unsteady)} min</span></button>)}</div>
      <details className="fold"><summary>Choose checks one by one</summary><fieldset className="grid">{GROUPS.filter(g => !(unsteady && g.oneLeg)).map(g => <label key={g.name}><input type="checkbox" checked={picked.includes(g.name)} onChange={() => onPick(picked.includes(g.name) ? picked.filter(x => x !== g.name) : [...picked, g.name])} /><span>{g.name}<small>{g.what}</small></span></label>)}</fieldset></details>
      <button className="primary go" disabled={!ids.length} onClick={onStart}>{!ids.length ? 'Pick at least one check' : `${SIM ? 'Start simulation' : 'Start the check'}, about ${mins(picked, unsteady)} min`}</button>
      {(past.length > 0 || hasReport) && <p>{past.length > 0 && `Last check: ${new Date(past.at(-1)!.date).toLocaleDateString()}. `}{hasReport ? <a href="#/report">See the full report</a> : <a href="#/progress">See what changed</a>}</p>}</section>
      <aside className="tile"><Figure id="postureFront" label="A 3D person standing in view of the camera" /><h2>Set up your space</h2>
        <ul><li>Stand your device upright and level, around hip height.</li><li>Stand 2 to 3 metres back so your whole body shows.</li>{ids.some(i => /^(ham|hipRot|balance|hipExt|lunge|slSquat)/.test(i)) && <li>Keep a sturdy chair nearby, to sit on and to hold.</li>}<li>Wear fitted clothes, with light in front of you.</li><li>Turn your sound up, so you can listen instead of looking.</li></ul></aside></div></main>
}
