import { SIM } from './camera'
import { ALL, GROUPS, idsFor, mins, QUICK } from './groups'
import type { Visit } from './history'
import { LOWER, Mast, Scan, UPPER, WHOLE } from './Stage'

const MAIN = [{ name: 'Quick', names: QUICK }, { name: 'Complete', names: ALL }]
const PARTS = ([['Upper body', 'upper'], ['Lower body', 'lower']] as const).map(([name, r]) => ({ name, names: GROUPS.filter(g => g.region.includes(r)).map(g => g.name) }))

export function CheckPage({ picked, unsteady, past, hasReport, onPick, onStart }: { picked: string[]; unsteady: boolean; past: Visit[]; hasReport: boolean; onPick: (names: string[]) => void; onStart: () => void }) {
  const ids = idsFor(picked, unsteady), same = (n: string[]) => n.length === picked.length && n.every(x => picked.includes(x)), set = [...MAIN, ...PARTS].find(x => same(x.names))?.name
  const parts = GROUPS.filter(g => picked.includes(g.name)), up = parts.some(g => g.region.includes('upper')), low = parts.some(g => g.region.includes('lower')), sit = ids.some(i => /^(ham|hipRot)/.test(i)), hold = ids.some(i => /^(balance|hipExt|lunge|slSquat)/.test(i))
  const what = set === 'Quick' ? `${ids.length} movements for your whole body. No chair needed.` : set === 'Complete' ? `All ${ids.length} movements, for a detailed look at each joint, left and right.` : `Your own choice of ${ids.length} movement${ids.length === 1 ? '' : 's'}.`
  return <main className="page checkpage">
      <Mast><h1 className="head">Body check</h1><Scan over={up && low ? WHOLE : up ? UPPER : low ? LOWER : []} label="A 3D person turning, with the areas you’ll check lighting up" />
        <div className="cap"><p>{what} Stand your phone upright at hip height, 2 to 3 metres away. A voice guides you.</p>
      <div className="seg" role="group" aria-label="Which check">{MAIN.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}>{s.name}<small>about {mins(s.names, unsteady)} min</small></button>)}</div>
      <button className="go" disabled={!ids.length} onClick={onStart}>{!ids.length ? 'Pick at least one movement' : `${SIM ? 'Start simulation' : 'Start the check'}, about ${mins(picked, unsteady)} min`}</button></div></Mast>
    <div className="split"><section>
      <details className="fold solo"><summary>Choose your own</summary><div className="row">{PARTS.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}>{s.name}, {mins(s.names, unsteady)} min</button>)}<button onClick={() => onPick([])} disabled={!picked.length}>Clear all</button></div>
        <fieldset className="grid">{GROUPS.filter(g => !(unsteady && g.oneLeg)).map(g => <label key={g.name}><input type="checkbox" checked={picked.includes(g.name)} onChange={() => onPick(picked.includes(g.name) ? picked.filter(x => x !== g.name) : [...picked, g.name])} /><span>{g.name}<small>{g.what}</small></span></label>)}</fieldset></details>
      {(past.length > 0 || hasReport) && <p>{past.length > 0 && `Last check: ${new Date(past.at(-1)!.date).toLocaleDateString()}. `}{hasReport ? <a href="#/report">See the full report</a> : <a href="#/progress">See what changed</a>}</p>}</section>
      <aside className="tile"><h2>Set up your space</h2>
        <ul><li>Stand your device upright and level, around hip height.</li><li>Stand 2 to 3 metres back so your whole body shows.</li>{sit ? <li>Keep a sturdy chair nearby, to sit on and to hold.</li> : hold && <li>Stand within reach of a wall or something sturdy, for balance.</li>}<li>Wear fitted clothes, with light in front of you.</li><li>Turn your sound up, so you can listen instead of looking.</li></ul></aside></div></main>
}
