import { Bar } from './Bar'
import { SIM } from './camera'
import { ALL, GROUPS, idsFor, mins, QUICK } from './groups'
import type { Visit } from './history'
import { Measured, Scene3D } from './Stage'

const MAIN = [{ name: 'Quick', names: QUICK }, { name: 'Complete', names: ALL }]
const PARTS = ([['Upper body', 'upper'], ['Lower body', 'lower']] as const).map(([name, r]) => ({ name, names: GROUPS.filter(g => g.region.includes(r)).map(g => g.name) }))

export function CheckPage({ picked, unsteady, past, hasReport, onPick, onStart }: { picked: string[]; unsteady: boolean; past: Visit[]; hasReport: boolean; onPick: (names: string[]) => void; onStart: () => void }) {
  const ids = idsFor(picked, unsteady), same = (n: string[]) => n.length === picked.length && n.every(x => picked.includes(x)), set = [...MAIN, ...PARTS].find(x => same(x.names))?.name
  const parts = GROUPS.filter(g => picked.includes(g.name)), up = parts.some(g => g.region.includes('upper')), low = parts.some(g => g.region.includes('lower')), sit = ids.some(i => /^(ham|hipRot)/.test(i)), hold = ids.some(i => /^(balance|hipExt|lunge|slSquat)/.test(i))
  const what = set === 'Quick' ? `${ids.length} movements for your whole body. No chair needed.` : set === 'Complete' ? `All ${ids.length} movements, for a detailed look at each joint, left and right.` : `Your own choice of ${ids.length} movement${ids.length === 1 ? '' : 's'}.`
  return <><Bar title="Check" /><main className="page checkpage">
    <Scene3D className="tone t-trunk hero"><Measured upper={up} lower={low} />
      <div className="herotext"><h2>How do you move?</h2><p>{what} A voice guides you.</p>
        <div className="seg" role="group" aria-label="Which check">{MAIN.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}>{s.name}<small>about {mins(s.names, unsteady)} min</small></button>)}</div>
        <button className="go" disabled={!ids.length} onClick={onStart}>{!ids.length ? 'Pick at least one movement' : `${SIM ? 'Start simulation' : 'Start the check'}, about ${mins(picked, unsteady)} min`}</button>
        {(past.length > 0 || hasReport) && <p className="lastcheck">{past.length > 0 && `Last check: ${new Date(past.at(-1)!.date).toLocaleDateString()}. `}{hasReport ? <a href="#/report">See the full report</a> : <a href="#/progress">See what changed</a>}</p>}</div></Scene3D>
    <section><h2>Set up your space</h2>
      <ul className="setup"><li><b>Phone or laptop upright</b>Level, at about hip height.</li><li><b>2 to 3 metres back</b>Your whole body should show.</li><li><b>{sit ? 'A sturdy chair nearby' : hold ? 'A wall within reach' : 'Fitted clothes'}</b>{sit ? 'To sit on and to hold.' : hold ? 'Something to hold for balance.' : 'So your joints are easy to see.'}</li><li><b>Light in front, sound up</b>{sit || hold ? 'Fitted clothes help too. Listen instead of looking.' : 'Listen instead of looking.'}</li></ul></section>
    <details className="fold"><summary>Choose your own movements</summary><div className="filters">{PARTS.map(s => <button key={s.name} aria-pressed={same(s.names)} onClick={() => onPick(s.names)}>{s.name}, {mins(s.names, unsteady)} min</button>)}<button onClick={() => onPick([])} disabled={!picked.length}>Clear all</button></div>
      <fieldset className="grid">{GROUPS.filter(g => !(unsteady && g.oneLeg)).map(g => <label key={g.name}><input type="checkbox" checked={picked.includes(g.name)} onChange={() => onPick(picked.includes(g.name) ? picked.filter(x => x !== g.name) : [...picked, g.name])} /><span>{g.name}<small>{g.what}</small></span></label>)}</fieldset></details></main></>
}
