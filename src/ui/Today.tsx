import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { between, dateOf, dayOf, due, isDone, KEEP, markOf, minutes, planOn, RETEST_DAYS, setsDone, setsOf, shift, streak, type Days, type Mark, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { doseOf, ExerciseRow } from './ExerciseRow'
import { Figure, likeOf } from './Figure'
import { hueOf, Poster, Scan, Stage, WHOLE, worked } from './Stage'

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

const Play = () => <span className="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg></span>
const greeting = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon' }

/** Before there is a plan. */
export const NoPlan = ({ minutes, onGeneral }: { minutes: number; onGeneral: () => void }) => <main className="page home"><h1>{greeting()}</h1>
  <a className="stagebox sky feature" href="#/check"><Scan over={WHOLE} label="A 3D person turning, with the areas the check covers lighting up" />
    <div className="cap"><h2>How does your body move?</h2><p>Follow a voice through simple movements. You’ll see what’s tight or uneven, and get a plan for it.</p><span className="btn primary">Check my body, about {minutes} min</span></div></a>
  <h2>Got a minute?</h2><p className="under">Do one set. The coach counts and corrects you.</p>
  <div className="reel">{(['squat', 'wallAngel', 'pushup', 'sideStretch', 'plank', 'curl'] as const).map(id => <Poster key={id} id={id} note={doseOf(id).replace(/^\d+ (sets|holds) of/, 'One set of')} />)}</div>
  <Stage hue="sage" className="offer"><Figure still id={likeOf('hinge')} exercise="hinge" label="" /><div><h2>Start gently</h2><p>Five easy exercises a day. Swap them after a body check.</p><button onClick={onGeneral}>Use this plan</button></div></Stage></main>

export function Today({ programmes, days, onStart }: { programmes: Programme[]; days: Days; onStart: (id: ExerciseId) => void }) {
  const today = dayOf(new Date()), plan = planOn(programmes, today)!, items = due(programmes, today), log = days[today] ?? {}, workouts = workoutDays()
  const left = items.filter(i => !isDone(i.id, log[i.id])), next = left[0], mark = (d: string) => markOf(programmes, days, workouts, d, today)
  const s = streak(programmes, days, workouts, today), kept = mark(today) === 'done', goal = GOALS.find(g => g > s.now), need = Math.min(KEEP, items.length), age = between(plan.from, today)
  const note = (id: ExerciseId) => { const d = log[id], n = setsDone(id, d); return !d || d.ticked ? undefined : n && isCoached(id) ? `${doseOf(id)}. ${Math.min(n, setsOf(id))} of ${setsOf(id)} sets done` : !n && (d.left || d.right) ? `${doseOf(id)}. One side done` : undefined }
  return <main className="page home"><header className="hi"><div><p className="date">{dateOf(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>{!items.length ? 'Rest day' : !left.length ? 'Done for today' : greeting()}</h1></div><a className={`flame ${kept ? 'lit' : ''}`} href="#/progress" aria-label={`${s.now} day streak`}><b>{s.now}</b><span>day streak</span></a></header>
    <div className="split"><section>
      {next ? <button className={`stagebox feature ${hueOf(next.id)}`} onClick={() => onStart(next.id)}><Figure key={next.id} id={likeOf(next.id)} exercise={next.id} label={`Demonstration: ${EXERCISES[next.id].name}`} />
          <span className="cap line"><span><small>{left.length < items.length ? 'Up next' : 'First up'}</small><strong>{EXERCISES[next.id].name}</strong><span>{doseOf(next.id)}</span></span><Play /></span></button>
        : items.length ? <Stage hue="ink" className="feature"><Figure spin id="postureFront" muscles={worked(items.map(i => i.id)).muscles} label="A 3D person with the muscles you used today lit up" /><div className="cap"><h2>All {items.length} done</h2><p>You worked your {list(worked(items.map(i => i.id)).names.slice(0, 4))}. Extra sets are optional.</p></div></Stage>
        : <Stage hue="lilac" className="feature"><Figure id="sideBend" label="A 3D person stretching gently to the side" /><div className="cap"><h2>Let your body catch up</h2><p>Rest is part of the plan, and it won’t break your streak. {plan.items.length === plan.out.length && 'You’ve left out every exercise, so do a new check or put one back.'}</p></div></Stage>}
      {items.length > 0 && <><div className="ticks" role="progressbar" aria-label="Exercises done today" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={items.length - left.length}>{items.map(({ id }) => <i key={id} className={isDone(id, log[id]) ? 'on' : ''} />)}</div>
        <p className="under">{items.length - left.length} of {items.length} done{left.length > 0 && `, about ${minutes(left)} min left`}</p>
        <ul className="exlist">{items.map(({ id }) => <ExerciseRow key={id} id={id} note={note(id)} done={isDone(id, log[id])} />)}</ul></>}
      {plan.out.length > 0 && <p className="quiet">Left out: {plan.out.map((id, i) => <span key={id}>{i > 0 && ', '}<a href={`#/exercise/${id}`}>{EXERCISES[id].name}</a></span>)}. Open one to put it back.</p>}
      <p className="quiet">Skip today if you’re ill, dizzy, or have chest pain or a new injury. Stop anything that hurts.</p></section>
      <aside><section className="tile"><h2>This week</h2><Calendar weeks={1} mark={mark} today={today} />
        <p>{kept ? 'Today counts.' : items.length ? `Finish ${need === 1 ? 'one exercise' : `any ${need} exercises`} and today counts.` : 'Enjoy your rest day.'}{goal && s.now > 0 && ` Next goal: ${goal} days.`}{s.used && !kept && items.length > 0 && ' You’ve used this week’s free missed day, so today matters.'}</p></section>
        {age >= RETEST_DAYS && <section className="tile"><h2>Time to check again</h2><p>You’ve followed this plan for {age} days. Repeat your check to see what changed and update your plan.</p><p><a className="btn" href="#/check">Repeat the check</a></p></section>}</aside></div></main>
}
