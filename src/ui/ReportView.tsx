import { Bar } from './Bar'
import { Thumb } from './ExerciseRow'
import { useState } from 'react'
import type { CheckId } from '../analysis/checks'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { buildReport, checkName, groupOf, type Finding } from '../analysis/findings'
import type { CheckResult } from '../analysis/runner'
import { isCoached } from '../coach/coach'
import { ExerciseSteps } from './ExerciseSteps'
import { followUp } from './groups'
import { TRACKED } from './history'

export function ReportView({ results, before, unsteady, onRedo, onHome, onCoach, onDaily, hasDaily }: { /** Makes this plan the daily one. */ onDaily: (plan: { id: ExerciseId; why: string }[]) => void; hasDaily: boolean; onCoach: (id: ExerciseId) => void; results: CheckResult[]; /** The latest earlier value of each number, from whichever check measured it. */ before?: Record<string, number>; unsteady: boolean; onRedo: (ids: CheckId[]) => void; onHome: () => void }) {
  const [r] = useState(() => buildReport(results))
  const shots = new Map(results.map(x => [x.id, x.snapshot]))
  const used = new Set<string>()
  const rows = TRACKED.filter(t => r.numbers[t.key] !== undefined)
  const n = r.findings.length, { left, next } = followUp(r, results.map(x => x.id), unsteady), more = next.flatMap(x => x.ids)
  // Left and right versions of the same thing are one thing to work on.
  const groups = [...r.findings.reduce((m, f) => m.set(groupOf(f), [...(m.get(groupOf(f)) ?? []), f]), new Map<string, Finding[]>()).values()], covered = groups.slice(0, 3).every(g => g.some(f => f.exercises.some(id => r.plan.some(p => p.id === id)))), coached = r.plan.filter(p => isCoached(p.id)).length
  const show = (g: Finding[]) => {
    const f = g[0], id = f.from.find(x => shots.get(x) && !used.has(x)); if (id) used.add(id) // each picture once
    return <article key={f.id} className={`finding ${id ? 'withshot' : ''}`}>
      {id && <img src={shots.get(id)} alt={`You during ${checkName(id)}, with the measurement drawn on`} />}
      <div><h3>{f.title}</h3><p className="tags"><span className={f.level}>{f.level === 'clear' ? 'Stands out' : 'Slight'}</span><span>{f.confidence}</span></p>
        <p>{f.seen}</p>{g.slice(1).map(o => <p key={o.id}><b>{o.title}.</b> {o.seen}</p>)}<details className="more"><summary>What it can mean</summary><p>{f.means}</p></details></div></article>
  }
  return (
    <><Bar title="Your report" onBack={onHome} /><main className="page report">
      <header>
        <h2>{n ? 'What we found' : r.fine.length ? 'Nothing stood out' : 'Not enough to go on'}</h2>
        <p>{n ? `${r.fine.length ? `${r.fine.length} thing${r.fine.length > 1 ? 's' : ''} looked good. ` : ''}${groups.length > 1 ? `Start with ${groups.length > 3 ? 'three' : 'these'}. ${covered ? 'Your plan works on them.' : ''}` : 'There’s one thing to work on.'}` : r.fine.length ? 'The checks that worked were all within the expected range.' : 'No check gave a clear reading. Try again with more light and your whole body in view.'}</p>
      </header>
      {r.hurt.length > 0 && <section className="notice"><h2>You stopped because of pain</h2><p>{r.hurt.map(checkName).join(', ')}. Have a physiotherapist or doctor look at this before you train that area. Exercises that load it are left out below.</p></section>}

      {r.fine.length > 0 && <section className="good"><h2>Looks good</h2><ul className="fine">{r.fine.slice(0, 3).map(x => <li key={x}>{x}</li>)}</ul>
        {r.fine.length > 3 && <details className="more"><summary>{r.fine.length - 3} more</summary><ul className="fine">{r.fine.slice(3).map(x => <li key={x}>{x}</li>)}</ul></details>}</section>}

      {groups.length > 0 && <section><h2>{groups.length > 3 ? 'Work on these first' : 'Work on this'}</h2>{groups.slice(0, 3).map(show)}
        {groups.length > 3 && <details className="more rest"><summary>{groups.length - 3} smaller thing{groups.length > 4 ? 's' : ''}</summary>{groups.slice(3).map(show)}</details>}
        <p className="quiet">These are movement patterns, not a diagnosis.</p></section>}

      {r.plan.length > 0 && <section>
        <h2 className="big">Your {left.length ? 'starting ' : ''}plan</h2>{left.length > 0 && <p>Based on the movements you did. More checks can make it more specific.</p>}
        <p>{r.plan.length} exercise{r.plan.length > 1 ? 's' : ''}, one guided session a day.{coached > 0 && ` The camera coaches ${coached === r.plan.length ? 'all of them' : `${coached} of them`}.`} Repeat the check after two weeks.</p>
        <p><button className="go" onClick={() => onDaily(r.plan)}>Make this my daily plan</button></p>
        {hasDaily && <p className="quiet">It replaces your current daily plan. Your streak stays.</p>}
        <ul className="plan">{r.plan.map(p => { const x = EXERCISES[p.id]; return (
          <li key={p.id}><details><summary><Thumb id={p.id} /><span><b>{x.name}</b><small>{x.dose}</small></span></summary>
            <ExerciseSteps id={p.id} /><p><b>Chosen because:</b> {p.why.charAt(0).toLowerCase() + p.why.slice(1)}.</p></details>{isCoached(p.id) && <button className="primary" onClick={() => onCoach(p.id)} aria-label={`Coach me through ${x.name}`}>Coach me</button>}</li>) })}</ul>
      </section>}

      {next.length > 0 && <section className="tile closer"><h2>Look closer</h2><p>These would help explain what showed up.</p>
        <ul>{next.map(x => <li key={x.name}><b>{x.name}.</b> Because: {x.why.charAt(0).toLowerCase() + x.why.slice(1)}.</li>)}</ul>
        <button onClick={() => onRedo(more)}>Check {next.length > 1 ? 'these' : 'this'} now, about {Math.max(1, Math.round(more.length / 2))} min</button><p className="quiet">The results are added to this report.</p></section>}

      {left.length > 0 && r.fine.length + n > 0 && <section><h2>Not checked</h2><p>This was a shorter look. It says nothing about: {left.map(x => x.toLowerCase()).join(', ')}. <a href="#/check">Do more checks</a></p></section>}
      {r.unsure.length > 0 && <section><h2>Couldn’t tell</h2><ul>{r.unsure.map(u => <li key={u.id}><b>{checkName(u.id)}.</b> {u.why}</li>)}</ul>
        <button onClick={() => onRedo(r.unsure.map(u => u.id))}>Redo {r.unsure.length > 1 ? 'these checks' : 'this check'}</button></section>}

      {rows.length > 0 && <details className="more numbers"><summary>Your numbers</summary>
        <table><thead><tr><th>Measure</th><th>Today</th><th>Since last time</th></tr></thead>
          <tbody>{rows.map(t => { const now = r.numbers[t.key], old = before?.[t.key], d = old === undefined ? null : Math.round(now) - Math.round(old)
            return <tr key={t.key}><td>{t.name}</td><td>{Math.round(now)}{t.unit}</td><td>{d === null ? 'No earlier result' : Math.abs(d) < 5 ? 'About the same' : `${d > 0 ? '+' : '−'}${Math.abs(d)}${t.unit}, ${d * t.better > 0 ? 'better' : 'lower than before'}`.replace('lower than before', t.better < 0 ? 'more than before' : 'less than before')}</td></tr> })}</tbody></table>
        <p className="quiet">Changes under 5 are within normal camera error.</p></details>}

      <footer><button className="primary" onClick={onHome}>Finish</button><button onClick={() => { document.querySelectorAll<HTMLDetailsElement>('.report details').forEach(d => { d.open = true }); window.print() }}>Print or save PDF</button>
        <p className="quiet">This prototype has not been clinically validated and cannot diagnose injury. See a professional for pain, numbness, weakness, or anything that worries you.</p></footer>
    </main></>
  )
}
