import { useState } from 'react'
import type { CheckId } from '../analysis/checks'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { buildReport, checkName } from '../analysis/findings'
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
  return (
    <main className="page report">
      <header>
        <h1>{n ? `${n} thing${n > 1 ? 's' : ''} to work on` : r.fine.length ? 'Nothing stood out' : 'Not enough to go on'}</h1>
        <p>{n ? 'Strongest first. These are movement patterns, not a diagnosis.' : r.fine.length ? 'The checks that worked were all within the expected range.' : 'No check gave a clear reading. Try again with more light and your whole body in view.'}</p>
      </header>
      {r.hurt.length > 0 && <section className="notice"><h2>You stopped because of pain</h2><p>{r.hurt.map(checkName).join(', ')}. Have a physiotherapist or doctor look at this before you train that area. Exercises that load it are left out below.</p></section>}

      {r.findings.map(f => {
        // Show each picture once, beside the first finding it supports.
        const id = f.from.find(x => shots.get(x) && !used.has(x)); if (id) used.add(id)
        return <article key={f.id} className={`finding ${id ? 'withshot' : ''}`}>
          {id && <img src={shots.get(id)} alt={`You during ${checkName(id)}, with the measurement drawn on`} />}
          <div>
            <h2>{f.title}</h2>
            <p className="tags"><span className={f.level}>{f.level === 'clear' ? 'Stands out' : 'Slight'}</span><span>{f.confidence}</span></p>
            <p>{f.seen}</p><p>{f.means}</p>
          </div>
        </article>
      })}

      {next.length > 0 && <section className="tile closer"><h2>Look closer</h2><p>These would help explain what showed up.</p>
        <ul>{next.map(x => <li key={x.name}><b>{x.name}.</b> Because: {x.why.charAt(0).toLowerCase() + x.why.slice(1)}.</li>)}</ul>
        <button onClick={() => onRedo(more)}>Check {next.length > 1 ? 'these' : 'this'} now, about {Math.max(1, Math.round(more.length / 2))} min</button><p className="quiet">The results are added to this report.</p></section>}

      {r.plan.length > 0 && <section>
        <h2 className="big">Your {left.length ? 'starting ' : ''}plan</h2>{left.length > 0 && <p>Based on the movements you did. More checks can make it more specific.</p>}
        <p><button className="go" onClick={() => onDaily(r.plan)}>Make this my daily plan</button></p>
        <p className="quiet">Shows what to do each day, with rest days, streaks and progress.{hasDaily && ' It replaces your current daily plan. Your streak stays.'}</p>
        <p>Do these for two weeks, then repeat the check. A mild stretch is fine. Stop if anything hurts.</p>
        {r.plan.some(p => isCoached(p.id)) && <p>Pick “Coach me” to do an exercise on camera. The app counts, watches your form and tells you what to fix.</p>}
        <ul className="plan">{r.plan.map(p => { const x = EXERCISES[p.id]; return (
          <li key={p.id}><details><summary><span><b>{x.name}</b><small>{x.kind}. {x.dose}</small></span></summary>
            <ExerciseSteps id={p.id} /><p><b>Chosen because:</b> {p.why.charAt(0).toLowerCase() + p.why.slice(1)}.</p></details>{isCoached(p.id) && <button className="primary" onClick={() => onCoach(p.id)} aria-label={`Coach me through ${x.name}`}>Coach me</button>}</li>) })}</ul>
      </section>}

      {r.fine.length > 0 && <section><h2>Looks good</h2><ul className="fine">{r.fine.map(x => <li key={x}>{x}</li>)}</ul></section>}
      {left.length > 0 && r.fine.length + n > 0 && <section><h2>Not checked</h2><p>This was a shorter look. It says nothing about: {left.map(x => x.toLowerCase()).join(', ')}. <a href="#/check">Do more checks</a></p></section>}
      {r.unsure.length > 0 && <section><h2>Couldn’t tell</h2><ul>{r.unsure.map(u => <li key={u.id}><b>{checkName(u.id)}.</b> {u.why}</li>)}</ul>
        <button onClick={() => onRedo(r.unsure.map(u => u.id))}>Redo {r.unsure.length > 1 ? 'these checks' : 'this check'}</button></section>}

      {rows.length > 0 && <section><h2>Your numbers</h2>
        <table><thead><tr><th>Measure</th><th>Today</th><th>Since last time</th></tr></thead>
          <tbody>{rows.map(t => { const now = r.numbers[t.key], old = before?.[t.key], d = old === undefined ? null : Math.round(now) - Math.round(old)
            return <tr key={t.key}><td>{t.name}</td><td>{Math.round(now)}{t.unit}</td><td>{d === null ? 'No earlier result' : Math.abs(d) < 5 ? 'About the same' : `${d > 0 ? '+' : '−'}${Math.abs(d)}${t.unit}, ${d * t.better > 0 ? 'better' : 'lower than before'}`.replace('lower than before', t.better < 0 ? 'more than before' : 'less than before')}</td></tr> })}</tbody></table>
        <p className="quiet">Changes under 5 are within normal camera error.</p></section>}

      <footer><button className="primary" onClick={onHome}>Finish</button><button onClick={() => window.print()}>Print or save PDF</button>
        <p className="quiet">This prototype has not been clinically validated and cannot diagnose injury. See a professional for pain, numbness, weakness, or anything that worries you.</p></footer>
    </main>
  )
}
