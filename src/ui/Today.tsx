import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { between, dateOf, dayOf, due, isDone, KEEP, markOf, minutes, planOn, RETEST_DAYS, setsDone, setsOf, shift, streak, type Days, type Mark, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { doseOf, ExerciseRow } from './ExerciseRow'
import { Figure } from './Figure'

export const workoutDays = () => new Set(sessions().map(s => dayOf(new Date(s.date))))
const GOALS = [3, 7, 14, 30, 60, 100, 200, 365]
export const SAY: Record<Mark | 'later', string> = { done: 'done', rest: 'rest day', missed: 'missed', open: 'not done yet', before: 'before your plan', later: 'to come' }
export const monday = (d: string) => shift(d, -((dateOf(d).getDay() + 6) % 7))

/** Weeks of days, Monday first. */
export function Calendar({ weeks, mark, today }: { weeks: number; mark: (d: string) => Mark; today: string }) {
  const first = shift(monday(today), -7 * (weeks - 1)), days = Array.from({ length: weeks * 7 }, (_, i) => shift(first, i))
  return <div className="cal" role="list" aria-label={weeks > 1 ? `The last ${weeks} weeks` : 'This week'}>
    {days.slice(0, 7).map(d => <span key={d} className="wd" aria-hidden="true">{dateOf(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>)}
    {days.map(d => { const m = d > today ? 'later' : mark(d)
      return <span key={d} role="listitem" className={`day ${m} ${d === today ? 'now' : ''}`} aria-label={`${dateOf(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ${SAY[m]}`}>{dateOf(d).getDate()}</span> })}</div>
}

/** Before there is a plan. */
export const NoPlan = ({ onGeneral }: { onGeneral: () => void }) => <main className="page"><h1>Start with a plan</h1>
  <div className="welcome"><div><p className="lede">A body check finds what’s stiff or uneven for you, and builds your daily plan around it.</p>
    <p className="cta"><a className="btn primary" href="#/check">Do a body check</a></p>
    <p>No time for that now? Begin with five gentle exercises, and swap them after a check.</p><p><button onClick={onGeneral}>Use the general plan</button></p></div>
    <Figure id="fold" label="A 3D person bending forward" /></div></main>

export function Today({ programmes, days, onStart }: { programmes: Programme[]; days: Days; onStart: (id: ExerciseId) => void }) {
  const today = dayOf(new Date()), plan = planOn(programmes, today)!, items = due(programmes, today), log = days[today] ?? {}, workouts = workoutDays()
  const left = items.filter(i => !isDone(i.id, log[i.id])), next = left[0], mark = (d: string) => markOf(programmes, days, workouts, d, today)
  const s = streak(programmes, days, workouts, today), kept = mark(today) === 'done', goal = GOALS.find(g => g > s.now), need = Math.min(KEEP, items.length), age = between(plan.from, today)
  const note = (id: ExerciseId) => { const d = log[id], n = setsDone(id, d); return !d || d.ticked ? undefined : n && isCoached(id) ? `${doseOf(id)}. ${Math.min(n, setsOf(id))} of ${setsOf(id)} sets done` : !n && (d.left || d.right) ? `${doseOf(id)}. One side done` : undefined }
  return <main className="page"><p className="date">{dateOf(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>{!items.length ? 'Rest day' : !left.length ? 'Done for today' : 'Today’s plan'}</h1>
    <div className="split"><section>
      {items.length > 0 ? <><p className="lede">{left.length ? `${items.length - left.length} of ${items.length} done. About ${minutes(items)} minutes for everything, and one set of each still counts.` : 'Nice work. Extra sets are optional.'}</p>
        <div className="meter" role="progressbar" aria-label="Exercises done today" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={items.length - left.length}><i style={{ width: `${100 * (items.length - left.length) / items.length}%` }} /></div>
        {next && <button className="primary go" onClick={() => onStart(next.id)}>{left.length < items.length ? 'Next' : 'Start'}: {EXERCISES[next.id].name}</button>}
        <ul className="exlist">{items.map(({ id }) => <ExerciseRow key={id} id={id} note={note(id)} done={isDone(id, log[id])} />)}</ul></>
        : <p className="lede">Rest is part of the plan, and it won’t break your streak. {plan.items.length === plan.out.length && 'You’ve left out every exercise, so do a new check or put one back.'}</p>}
      {plan.out.length > 0 && <p className="quiet">Left out: {plan.out.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={`#/exercise/${id}`}>{EXERCISES[id].name}</a></span>)}. Open one to put it back.</p>}
      <p className="quiet">Skip today if you’re ill, dizzy, or have chest pain or a new injury. Stop anything that hurts.</p></section>
      <aside><section className="tile dark"><p className="num">{s.now}</p><p><b>day streak</b><br />{kept ? 'Today counts.' : items.length ? `Finish ${need === 1 ? 'one exercise' : `any ${need} exercises`} to count today.` : 'Enjoy your rest day.'}{goal && s.now > 0 && ` Next goal: ${goal} days.`}</p>
        {s.used && !kept && items.length > 0 && <p className="wide">You’ve used this week’s free missed day, so today matters.</p>}</section>
        <section className="tile"><h2>This week</h2><Calendar weeks={1} mark={mark} today={today} /><p><a href="#/progress">See your progress</a></p></section>
        {age >= RETEST_DAYS && <section className="tile"><h2>Time to check again</h2><p>You’ve followed this plan for {age} days. Repeat your check to see what changed and update your plan.</p><p><a className="btn" href="#/check">Repeat the check</a></p></section>}</aside></div></main>
}
