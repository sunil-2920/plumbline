import { useState } from 'react'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { between, dateOf, dayOf, due, formChange, isDone, KEEP, markOf, minutes, planOn, RETEST_DAYS, setsDone, setsOf, shift, streak, type Days, type Mark, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { ExerciseSteps } from './ExerciseSteps'
import { TRACKED, type Visit } from './history'

export const workoutDays = () => new Set(sessions().map(s => dayOf(new Date(s.date))))
export const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
const GOALS = [3, 7, 14, 30, 60, 100, 200, 365]
const SAY: Record<Mark, string> = { done: 'done', rest: 'rest day', missed: 'missed', open: 'not done yet', before: 'before your plan' }

/** Four weeks, Monday first. */
function Calendar({ mark, today }: { mark: (d: string) => Mark; today: string }) {
  const monday = shift(today, -((dateOf(today).getDay() + 6) % 7)), days = Array.from({ length: 28 }, (_, i) => shift(monday, i - 21))
  return <><div className="cal" role="list" aria-label="The last four weeks">
    {days.slice(0, 7).map(d => <span key={d} className="wd" aria-hidden="true">{dateOf(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>)}
    {days.map(d => { const m = d > today ? 'later' : mark(d)
      return <span key={d} role="listitem" className={`day ${m} ${d === today ? 'now' : ''}`} aria-label={`${dateOf(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ${m === 'later' ? 'to come' : SAY[m]}`}>{dateOf(d).getDate()}</span> })}</div>
    <p className="quiet key"><span className="day done" />Done <span className="day rest" />Rest day <span className="day missed" />Missed</p></>
}

export function Today({ programmes, days, past, onCoach, onTick, onLeaveOut, onCheck, onDelete, onExit }: { programmes: Programme[]; days: Days; past: Visit[]; onCoach: (id: ExerciseId) => void; onTick: (id: ExerciseId) => void; onLeaveOut: (id: ExerciseId, out: boolean) => void; onCheck: () => void; onDelete: () => void; onExit: () => void }) {
  const today = dayOf(new Date()), plan = planOn(programmes, today)!, items = due(programmes, today), log = days[today] ?? {}, workouts = workoutDays()
  const [open, setOpen] = useState<ExerciseId | null>(null)
  const left = items.filter(i => !isDone(i.id, log[i.id])), next = left[0], mark = (d: string) => markOf(programmes, days, workouts, d, today)
  const s = streak(programmes, days, workouts, today), kept = mark(today) === 'done', goal = GOALS.find(g => g > s.now), need = Math.min(KEEP, items.length)
  const active = Object.keys(days).filter(d => mark(d) === 'done').length + [...workouts].filter(d => !days[d]).length
  const age = between(plan.from, today), form = formChange(days).filter(f => f.times > 1)
  const first = past[0], last = past.at(-1), rows = past.length > 1 ? TRACKED.flatMap(t => {
    // Not every check is done each time, so compare the first and latest time each number was measured.
    const seen = past.filter(v => v.numbers[t.key] !== undefined)
    return seen.length > 1 ? [{ t, a: Math.round(seen[0].numbers[t.key]), b: Math.round(seen.at(-1)!.numbers[t.key]) }] : []
  }) : []
  const moved = rows.filter(r => Math.abs(r.b - r.a) >= 5).sort((x, y) => (y.b - y.a) * y.t.better - (x.b - x.a) * x.t.better)
  const start = (id: ExerciseId) => { if (isCoached(id)) return onCoach(id); setOpen(id); requestAnimationFrame(() => document.getElementById(`do-${id}`)?.scrollIntoView({ block: 'start' })) }

  return <main className="narrow today">
    <p className="step">{dateOf(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>{!items.length ? 'Rest day' : !left.length ? 'Done for today' : 'Today’s plan'}</h1>
    <div className="streak"><p className="num">{s.now}</p><p><b>day streak</b><small>{kept ? 'Today counts.' : !items.length ? 'Rest is part of the plan, and it won’t break your streak.' : `Finish ${need === 1 ? 'one exercise' : `any ${need} exercises`} to count today.`} {goal && s.now > 0 && `Next goal: ${goal} days.`}</small></p></div>
    {s.used && !kept && items.length > 0 && <p className="quiet">You’ve used this week’s free missed day, so today matters for your streak.</p>}
    {age >= RETEST_DAYS && <div className="notice good"><p><b>You’ve followed this plan for {age} days.</b> Repeat your check to see what changed and get an updated plan.</p><button onClick={onCheck}>Repeat the check</button></div>}

    {items.length > 0 && <><p>{left.length ? `${items.length - left.length} of ${items.length} done. The full amount takes about ${minutes(items)} minutes. Short on time? One set of each still counts.` : 'Nice work. Extra sets are optional.'}</p>
      {next && <button className="primary big-go" onClick={() => start(next.id)}>{left.length < items.length ? 'Next' : 'Start'}: {EXERCISES[next.id].name}</button>}
      <ul className="plan">{items.map(({ id, why }) => { const x = EXERCISES[id], n = setsDone(id, log[id]), ok = n > 0, half = !ok && log[id] && (log[id]!.left > 0 || log[id]!.right > 0)
        return <li key={id} id={`do-${id}`} className={ok ? 'ok' : ''}><details open={open === id} onToggle={e => { const o = e.currentTarget.open; setOpen(c => (o ? id : c === id ? null : c)) }}><summary><span><b>{ok && <span aria-label="Done">✓ </span>}{x.name}</b><small>{x.dose.replace(/, (daily|3 days a week)$/, '')}{ok && isCoached(id) && !log[id]!.ticked ? `. ${Math.min(n, setsOf(id))} of ${setsOf(id)} sets done` : half ? '. One side done' : ''}</small></span></summary>
          {open === id && <ExerciseSteps id={id} />}<p><b>Chosen because:</b> {why.charAt(0).toLowerCase() + why.slice(1)}.</p>
          <p className="row">{isCoached(id) && <button onClick={() => onTick(id)}>{log[id]?.ticked ? 'Undo “done”' : 'Did it without the camera'}</button>}<button onClick={() => onLeaveOut(id, true)}>Hurts or doesn’t suit me</button></p></details>
          {isCoached(id) ? <button className={ok ? '' : 'primary'} onClick={() => onCoach(id)} aria-label={`Coach me through ${x.name}`}>{ok ? 'Another set' : 'Coach me'}</button> : <button className={ok ? '' : 'primary'} aria-pressed={ok} onClick={() => onTick(id)} aria-label={`${ok ? 'Undo' : 'Mark done'}: ${x.name}`}>{ok ? 'Undo' : 'Mark done'}</button>}</li> })}</ul></>}
    {plan.out.length > 0 && <p className="quiet">Left out: {plan.out.map(id => <span key={id}>{EXERCISES[id].name} <button className="link" onClick={() => onLeaveOut(id, false)} aria-label={`Put back ${EXERCISES[id].name}`}>Put back</button> </span>)}</p>}
    <p className="quiet">Skip today if you’re ill, dizzy, or have chest pain or a new injury. Stop anything that hurts.</p>

    <h2>Your progress</h2>
    <Calendar mark={mark} today={today} />
    <p><b>{plural(active, 'active day')}</b> so far. Best streak: <b>{plural(s.best, 'day')}</b>.</p>
    <p className="quiet">Rest days never break a streak, and you can miss one day a week. Logged workouts count too.</p>
    {form.length > 0 && <><h2>Your form</h2><table><thead><tr><th>Good form</th><th>First day</th><th>Latest</th></tr></thead><tbody>{form.map(f => <tr key={f.id}><td>{EXERCISES[f.id].name}</td><td>{f.first.share}%</td><td>{f.last.share}%</td></tr>)}</tbody></table><p className="quiet">The share of repetitions, or seconds held, that the camera counted as good form.</p></>}
    <h2>Your body</h2>
    {rows.length > 0 ? <>{moved.length > 0 && <table><thead><tr><th>Measure</th><th>First to latest</th><th>Change</th></tr></thead><tbody>{moved.map(({ t, a, b }) => <tr key={t.key}><td>{t.name}</td><td>{a}{t.unit} to {b}{t.unit}</td><td>{b > a ? '+' : '−'}{Math.abs(b - a)}, {(b - a) * t.better > 0 ? 'better' : 'worse'}</td></tr>)}</tbody></table>}
      <p className="quiet">{moved.length < rows.length && `${plural(rows.length - moved.length, 'other measure')} stayed about the same. `}From {plural(past.length, 'check')} since {new Date(first.date).toLocaleDateString()}. Changes under 5 are within normal camera error.</p></>
      : <p>{last ? `You’ve done one check, on ${new Date(last.date).toLocaleDateString()}. Repeat it${age < RETEST_DAYS ? ` in ${plural(RETEST_DAYS - age, 'day')}` : ''} to see what changed.` : 'Do a body check to get a plan that fits you, and to measure what changes.'}</p>}
    <button onClick={onExit}>Home</button><button onClick={onCheck}>{last ? 'Repeat the check' : 'Do a body check'}</button>
    <p className="quiet">Your plan and progress stay in this browser on this device. Clearing browser data removes them. <button className="link" onClick={() => { if (confirm('Delete your daily plan, streak and exercise history from this device?')) onDelete() }}>Delete plan and history</button></p>
  </main>
}
