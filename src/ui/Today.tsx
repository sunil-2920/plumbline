import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { between, dateOf, dayOf, due, isDone, isFull, markOf, minutes, needed, planOn, RETEST_DAYS, setsDone, setsOf, shift, streak, type Days, type Mark, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { doseOf } from './ExerciseRow'
import { Figure, likeOf } from './Figure'
import { Poster, Scan, Scene3D, WHOLE, worked } from './Stage'
import { toneOf } from './tone'

export const workoutDays = () => new Set(sessions().map(s => dayOf(new Date(s.date))))
/** a, b and c */
export const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`)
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

const greeting = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon' }

/** Before there is a plan. */
export const NoPlan = ({ minutes, onGeneral }: { minutes: number; onGeneral: () => void }) => <main className="page today fresh">
  <Scene3D className="tone t-trunk hero"><p className="herotop">{greeting()}</p><Scan over={WHOLE} label="A 3D person turning, with the areas the check covers lighting up" />
    <div className="herotext"><h1>How does your body move?</h1><p>See what’s tight or uneven, and get a plan for it.</p><a className="btn go" href="#/check">Quick body check, about {minutes} min</a></div></Scene3D>
  <aside className="side"><section className="tile starter"><h2>Not today?</h2><p>Start with five gentle exercises a day. You can swap them after a body check.</p><button onClick={onGeneral}>Use the gentle plan</button></section></aside>
  <section className="lane"><h2>Got a minute?</h2><p className="under">Do one set, counted and corrected live.</p>
    <div className="reel">{(['squat', 'wallAngel', 'pushup', 'sideStretch', 'curl'] as const).map(id => <Poster key={id} id={id} note={doseOf(id).replace(/^\d+ (sets|holds) of/, 'One set of')} />)}</div></section></main>

export function Today({ programmes, days, onStart }: { programmes: Programme[]; days: Days; onStart: () => void }) {
  const today = dayOf(new Date()), plan = planOn(programmes, today)!, items = due(programmes, today), log = days[today] ?? {}, workouts = workoutDays()
  const left = items.filter(i => !isFull(i.id, log[i.id])), next = left[0], mark = (d: string) => markOf(programmes, days, workouts, d, today)
  const s = streak(programmes, days, workouts, today), kept = mark(today) === 'done', goal = GOALS.find(g => g > s.now), need = needed(programmes, today), age = between(plan.from, today)
  const note = (id: ExerciseId) => { const d = log[id], n = setsDone(id, d); return !d || d.ticked ? doseOf(id) : n ? `${Math.min(n, setsOf(id))} of ${setsOf(id)} sets done` : d.left || d.right ? 'One side done' : doseOf(id) }
  const begun = items.some(i => log[i.id])
  return <main className="page today"><Scene3D className={`${next ? toneOf(next.id) : 'tone t-knee'} hero`}>
      <div className="herotop"><p>{dateOf(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>{s.now > 0 && <a className={`flame ${kept ? 'lit' : ''}`} href="#/progress" aria-label={`${s.now} day streak`}><b>{s.now}</b> day streak</a>}</div>
      {next ? <><Figure key={next.id} id={likeOf(next.id)} exercise={next.id} label={`Demonstration: ${EXERCISES[next.id].name}`} />
          <div className="herotext"><h1>Today’s session</h1><p>{left.length} exercise{left.length === 1 ? '' : 's'}{begun ? ' left' : ''}, starting with {EXERCISES[next.id].name.toLowerCase()}. Press start once, then just listen.</p><button className="go" onClick={onStart}>{begun ? 'Carry on' : 'Start'}, about {minutes(left)} min</button></div></>
        : items.length ? <><Figure spin id="postureFront" muscles={worked(items.map(i => i.id)).muscles} label="A 3D person with the muscles you used today lit up" /><div className="herotext"><h1>Done for today</h1><p>You worked your {list(worked(items.map(i => i.id)).names.slice(0, 4))}. Extra sets are optional.</p></div></>
        : <><Figure id="sideBend" label="A 3D person stretching gently to the side" /><div className="herotext"><h1>Rest day</h1><p>Rest is part of the plan, and it won’t break your streak. {plan.items.length === plan.out.length && 'You’ve left out every exercise, so do a new check or put one back.'}</p></div></>}</Scene3D>
    <aside className="side"><section className="tile"><h2>This week</h2><Calendar weeks={1} mark={mark} today={today} />
        <p>{kept ? 'Today counts.' : items.length ? `Do at least one set of ${need === 1 ? 'any exercise' : `any ${need} exercises`} and today counts.` : 'Enjoy your rest day.'}{goal && s.now > 0 && ` Next goal: ${goal} days.`}{s.used && !kept && items.length > 0 && ' You’ve used this week’s free missed day, so today matters.'}</p></section>
      {age >= RETEST_DAYS ? <section className="tile"><h2>Time to check again</h2><p>You’ve followed this plan for {age} days. Repeat your check to see what changed and update your plan.</p><p><a className="btn" href="#/check">Repeat the check</a></p></section>
        : <p className="quiet care">Skip today if you’re ill, dizzy, or have chest pain or a new injury. Stop anything that hurts.</p>}</aside>
    {items.length > 0 && <section className="lane"><header><h2>In this session</h2><p className="count5"><span className="ticks" role="progressbar" aria-label="Exercises done today" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={items.length - left.length}>{items.map(({ id }) => <i key={id} className={isFull(id, log[id]) ? 'on' : isDone(id, log[id]) ? 'half' : ''} />)}</span>{items.length - left.length} of {items.length} done</p></header>
      <div className="reel">{items.map(({ id }) => <Poster key={id} id={id} note={note(id)} done={isFull(id, log[id])} />)}</div>
      {plan.out.length > 0 && <p className="quiet">Left out: {plan.out.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={`#/exercise/${id}`}>{EXERCISES[id].name}</a></span>)}. Open one to put it back.</p>}</section>}</main>
}
