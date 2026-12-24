import { Bar } from './Bar'
import { CoachPick } from './CoachPick'
import { dayOf, doneOn, formChange, markOf, shift, streak, type Days, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { INFO, type CoachId } from '../workout/moves'
import { TRACKED, type Visit } from './history'
import { NATIVE } from './native'
import { BodyMap, Scene3D, worked } from './Stage'
import { Calendar, list, workoutDays } from './Today'

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

export function Progress({ programmes, days, past, onForgetPlan, onForgetChecks }: { programmes: Programme[]; days: Days; past: Visit[]; onForgetPlan: () => void; onForgetChecks: () => void }) {
  const today = dayOf(new Date()), workouts = workoutDays(), mark = (d: string) => markOf(programmes, days, workouts, d, today), s = streak(programmes, days, workouts, today)
  const active = Object.keys(days).filter(d => mark(d) === 'done').length + [...workouts].filter(d => !days[d]).length, form = formChange(days, sessions()).filter(f => f.times > 1)
  const rows = TRACKED.flatMap(t => {
    // Not every check is done each time, so compare the first and latest time each number was measured.
    const seen = past.filter(v => v.numbers[t.key] !== undefined)
    return seen.length > 1 ? [{ t, a: Math.round(seen[0].numbers[t.key]), b: Math.round(seen.at(-1)!.numbers[t.key]) }] : []
  })
  const moved = rows.filter(r => Math.abs(r.b - r.a) >= 5).sort((x, y) => (y.b - y.a) * y.t.better - (x.b - x.a) * x.t.better)
  const week = Array.from({ length: 7 }, (_, i) => shift(today, -i)), ids = new Set<CoachId>([...week.flatMap(d => doneOn(days, d)), ...sessions().filter(x => week.includes(dayOf(new Date(x.date)))).flatMap(x => x.sets.map(y => y.move))]), used = worked([...ids])
  const none = !active && !past.length && !s.best
  return <><Bar title="Progress"><a className="baricon" href="#/about">About</a></Bar><main className="page progress">
    <Scene3D className="tone t-trunk map"><BodyMap muscles={used.muscles} label={ids.size ? `A 3D person with these areas lit up: ${list(used.names)}` : 'A 3D person with no areas lit up yet'} />
      <div className="herotext"><h2>{ids.size ? `${used.names.length} area${used.names.length === 1 ? '' : 's'} in 7 days` : 'Light up your body'}</h2><p>{ids.size ? `${list(used.names).replace(/^./, c => c.toUpperCase())}.` : 'Finish an exercise and the areas it works light up here for seven days.'}</p>{!ids.size && <a className="btn go" href="#/exercises">Pick an exercise</a>}</div></Scene3D>
    <div className="cards">
      {!none && <><dl className="stats"><div><dd>{s.now}</dd><dt>day streak</dt></div><div><dd>{s.best}</dd><dt>best streak</dt></div><div><dd>{active}</dd><dt>active day{active === 1 ? '' : 's'}</dt></div><div><dd>{past.length}</dd><dt>body check{past.length === 1 ? '' : 's'}</dt></div></dl>
      <section className="tile"><h2>Last four weeks</h2><Calendar weeks={4} mark={mark} today={today} />
        <p className="quiet key"><span className="day done" />Done <span className="day rest" />Rest day <span className="day missed" />Missed</p>
        <p className="quiet">Rest days never break a streak, and you can miss one day a week. Logged workouts count too.</p></section></>}
      <section className="tile"><h2>Your form</h2>{form.length > 0 ? <><table><thead><tr><th>Good form</th><th>First day</th><th>Latest</th></tr></thead><tbody>{form.map(f => <tr key={f.id}><td>{INFO[f.id].name}</td><td>{f.first.share}%</td><td>{f.last.share}%</td></tr>)}</tbody></table><p className="quiet">The share of repetitions, or seconds held, that the camera counted as good form, in your plan, single exercises and workouts.</p></>
        : <p>Do the same exercise with the coach on two different days, in a workout or on its own, and your change in form shows here.</p>}</section>
      <section className="tile"><h2>Your body</h2>{rows.length > 0 ? <>{moved.length > 0 && <table><thead><tr><th>Measure</th><th>First to latest</th><th>Change</th></tr></thead><tbody>{moved.map(({ t, a, b }) => <tr key={t.key}><td>{t.name}</td><td>{a}{t.unit} to {b}{t.unit}</td><td>{b > a ? '+' : '−'}{Math.abs(b - a)}, {(b - a) * t.better > 0 ? 'better' : 'worse'}</td></tr>)}</tbody></table>}
        <p className="quiet">{moved.length < rows.length && `${plural(rows.length - moved.length, 'other measure')} stayed about the same. `}From {plural(past.length, 'check')} since {new Date(past[0].date).toLocaleDateString()}. Changes under 5 are within normal camera error.</p></>
        : <><p>{past.length ? `You’ve done one check, on ${new Date(past[0].date).toLocaleDateString()}. Repeat it after two weeks to see what changed.` : 'Your first check sets the starting point. Repeat it after two weeks to see what changed.'}</p><p><a className="btn" href="#/check">{past.length ? 'Repeat the check' : 'Do a body check'}</a></p></>}</section></div>
    <div className="picker"><h2>Who shows the exercises</h2><CoachPick /></div>
    <p className="quiet">All of this stays on this device. {NATIVE ? 'Deleting the app removes it.' : 'Clearing browser data removes it.'}
      {(programmes.length > 0 || Object.keys(days).length > 0) && <> <button className="link" onClick={() => { if (confirm('Delete your daily plan, streak and exercise history from this device?')) onForgetPlan() }}>Delete plan and history</button></>}
      {past.length > 0 && <> <button className="link" onClick={() => { if (confirm('Delete all saved check results from this device?')) onForgetChecks() }}>Delete check results</button></>} <a href="#/about">About Everform</a></p>
  </main></>
}
