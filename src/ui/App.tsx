import { Bar } from './Bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { CheckId } from '../analysis/checks'
import type { ExerciseId } from '../analysis/exercises'
import { buildReport } from '../analysis/findings'
import type { CheckResult } from '../analysis/runner'
import { isCoached } from '../coach/coach'
import { addSet, addTimed, begin, clearDaily, dayOf, due, isDone, leaveOut, loadDays, loadProgrammes, ONE_LEG, planOn, saveDays, saveProgrammes, STARTER, streak, tick, type Days, type Item, type Programme } from '../plan/daily'
import { sessions } from '../workout/log'
import { INFO, type CoachId } from '../workout/moves'
import { SIM } from './camera'
import { CheckPage } from './CheckPage'
import { Coach } from './Coach'
import { ExercisePage } from './ExercisePage'
import { idsFor, mins, QUICK } from './groups'
import { clearVisits, saveVisits, visits, type Visit } from './history'
import { Landing } from './Landing'
import { Library } from './Library'
import { Live } from './Live'
import { Progress } from './Progress'
import { ReportView } from './ReportView'
import { Session } from './Session'
import { Shell, type Tab } from './Shell'
import { NATIVE } from './native'
import { NoPlan, Today, workoutDays } from './Today'
import { welcomed, Welcome } from './Welcome'
import { Workout } from './Workout'

const FLAGS = ['Chest pain, or dizziness or fainting', 'Surgery, a fracture or a serious injury in the last 3 months', 'New numbness, tingling or weakness in an arm or leg', 'New loss of bladder or bowel control', 'Severe pain, or pain that wakes you at night', 'A doctor has told me not to exercise']
const PAGES = { about: 'Everform: good form, every rep', welcome: 'Welcome', today: 'Today', check: 'Check', train: 'Train', exercises: 'Exercises', exercise: 'Exercise', progress: 'Progress', safety: 'Before you move', stop: 'See a professional first', live: 'Body check', report: 'Your report', coach: 'Coach', workout: 'Workout', do: 'Exercise', session: 'Today’s session' }
type Page = keyof typeof PAGES
const isPage = (p: string): p is Page => Object.hasOwn(PAGES, p)
const isExercise = (x?: string): x is CoachId => !!x && Object.hasOwn(INFO, x)

/** How deep a screen lies: the four tabs, what opens from them, and the full-screen coach on top. */
const DEPTH: Partial<Record<Page, number>> = { today: 0, check: 0, train: 0, exercises: 0, progress: 0, coach: 3, live: 3, workout: 3, do: 3, welcome: 3, safety: 2, stop: 2, session: 2 }
const ORDER: Page[] = ['today', 'check', 'train', 'exercises', 'progress'], depth = (p: Page) => DEPTH[p] ?? 1
/** Which way the new screen comes in. */
const moveOf = (a: Page, b: Page) => { const d = depth(b) - depth(a); return Math.max(depth(a), depth(b)) === 3 ? (d < 0 ? 'down' : 'up') : d ? (d > 0 ? 'in' : 'out') : ORDER.indexOf(b) < ORDER.indexOf(a) ? 'prev' : 'next' }
const places = new Map<string, number>() // how far down each screen was left

/** The address decides the page, so the back button, links and refresh all work. */
function useRoute(home: Page) {
  const read = () => { const [p, arg] = location.hash.replace(/^#\/?/, '').split('/'); return isPage(p) ? { page: p, arg } : { page: home, arg: undefined } }
  const [route, setRoute] = useState(read), latest = useRef(read); latest.current = read
  const shown = useRef(route)
  const show = useCallback((fresh: boolean) => {
    const was = shown.current, next = latest.current(), move = moveOf(was.page, next.page), key = (r: typeof was) => `${r.page}/${r.arg ?? ''}`
    places.set(key(was), scrollY); shown.current = next
    // Going back, or to another tab, returns to where that screen was left.
    const change = () => { flushSync(() => setRoute(next)); scrollTo(0, fresh || move === 'in' || move === 'up' ? 0 : places.get(key(next)) ?? 0) }
    document.documentElement.dataset.move = move
    if (key(was) === key(next) || document.hidden || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
    // The screen must change even if the browser is too busy to draw the movement.
    let done = false; const once = () => { if (!done) { done = true; change() } }
    setTimeout(once, 400)
    const t = document.startViewTransition(once); t.ready.catch(() => {}); t.finished.catch(() => {})
  }, [])
  useEffect(() => { history.scrollRestoration = 'manual'; const on = () => show(false); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [show])
  /** `swap` leaves the current page out of the history: nobody wants to go back into a finished check. */
  const go = useCallback((to: string, swap = false) => { if (swap) { history.replaceState(null, '', `#/${to}`); queueMicrotask(() => show(true)) } else location.hash = `#/${to}` }, [show])
  return { ...route, go }
}

export function App() {
  // A simulated run never reads or changes the real plan.
  const [programmes, setProgrammes] = useState<Programme[]>(() => (SIM ? [] : loadProgrammes()))
  const [days, setDays] = useState<Days>(() => (SIM ? {} : loadDays()))
  const [past, setPast] = useState(visits)
  const [returning] = useState(() => programmes.length > 0 || past.length > 0 || sessions().length > 0 || Object.keys(days).length > 0)
  const { page, arg, go } = useRoute(returning || welcomed() && NATIVE ? 'today' : NATIVE || !welcomed() && matchMedia('(max-width: 720px)').matches ? 'welcome' : 'about')
  const [flags, setFlags] = useState<string[]>([]), [unsteady, setUnsteady] = useState(() => programmes.at(-1)?.unsteady ?? false)
  const [safe, setSafe] = useState(false), wanted = useRef<((unsteady: boolean) => void) | null>(null)
  const [picked, setPicked] = useState(QUICK)
  const [run, setRun] = useState<CheckId[]>([]), [results, setResults] = useState<CheckResult[]>([]), [redo, setRedo] = useState(false)
  const [before, setBefore] = useState<Visit['numbers']>()
  useEffect(() => { document.title = page === 'about' ? PAGES.about : `${page === 'exercise' && isExercise(arg) ? INFO[arg].name : PAGES[page]} | Everform` }, [page, arg])

  /** The safety questions come once per visit, right before the first movement. */
  const guard = (start: (unsteady: boolean) => void) => { if (safe) start(unsteady); else { wanted.current = start; go('safety') } }
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x])
  const changePlan = (p: Programme[]) => { setProgrammes(p); if (!SIM) saveProgrammes(p) }
  // Another tab may have added sets, so start from what is stored.
  const record = (f: (d: Days, today: string) => Days) => { const d = f(SIM ? days : { ...days, ...loadDays() }, dayOf(new Date())); setDays(d); if (!SIM) saveDays(d) }
  const daily = (items: Item[], u = unsteady) => { changePlan(begin(programmes, items, dayOf(new Date()), u)); go('today', true) }
  const now = dayOf(new Date()), current = planOn(programmes, now)

  const done = useCallback((r: CheckResult[]) => {
    const merged = [...results.filter(o => !r.some(n => n.id === o.id)), ...r]
    setResults(merged)
    if (!SIM) {
      const old = visits(), earlier = redo ? old.slice(0, -1) : old, numbers = buildReport(merged).numbers
      setBefore(earlier.length ? Object.assign({}, ...earlier.map(v => v.numbers)) : undefined)
      const next = Object.keys(numbers).length ? [...earlier, { date: new Date().toISOString(), numbers }] : old
      saveVisits(next); setPast(next)
    }
    go('report', true)
  }, [results, redo, go])
  const exit = useCallback(() => go(redo ? 'report' : 'check', true), [redo, go])
  const back = (to: string) => { if (history.length > 1) history.back(); else go(to, true) }

  const tab = useRef<Tab | undefined>(undefined); if (page === 'today' || page === 'check' || page === 'progress') tab.current = page; else if (page === 'train' || page === 'exercises') tab.current = 'train'
  const inPlan = (id: CoachId) => current?.items.find(i => i.id === id)
  const coach = (id: CoachId) => { if (inPlan(id)) go(`coach/${id}`); else guard(() => go(`coach/${id}`, !safe)) }

  // After an exercise: the next one in today's plan, or how to get a plan.
  const after = (id: CoachId) => {
    const n = current && due(programmes, now).find(i => i.id !== id && !isDone(i.id, days[now]?.[i.id]))
    return !current ? { label: `Quick body check, about ${mins(QUICK, unsteady)} min`, go: () => go('check', true) } : n ? { label: `Next: ${INFO[n.id].name}`, go: () => go(isCoached(n.id) && inPlan(id) ? `coach/${n.id}` : `exercise/${n.id}`, true) } : undefined
  }
  if (page === 'live' && run.length) return <Live ids={run} onDone={done} onExit={exit} />
  if (page === 'coach' && isExercise(arg) && (safe || inPlan(arg))) return <Coach key={arg} id={arg} next={after(arg)} gentler={arg === 'squat' ? { label: 'Try squats to a chair', go: () => go('coach/gobletSquat', true) } : undefined} unsteady={unsteady && (ONE_LEG as CoachId[]).includes(arg)} onExit={() => { if (inPlan(arg) && isDone(arg as ExerciseId, days[now]?.[arg as ExerciseId])) go('today', true); else back(`exercise/${arg}`) }}
    onSet={(side, sum, easy) => { record((d, t) => addSet(d, t, arg, side, sum, easy)) }} onHurt={() => { if (inPlan(arg)) changePlan(leaveOut(programmes, arg as ExerciseId, true)) }} />
  if (page === 'session' && current) return <Session items={due(programmes, now)} log={days[now] ?? {}} streak={streak(programmes, days, workoutDays(), now).now} onExit={() => go('today', true)} onSet={(id, side, sum, easy) => record((d, t) => addSet(d, t, id, side, sum, easy))} onTimed={id => record((d, t) => addTimed(d, t, id))}
    onHurt={id => changePlan(leaveOut(programmes, id, true))} />
  if (page === 'do' && isExercise(arg) && !isCoached(arg) && (safe || inPlan(arg))) return <Session alone items={[{ id: arg as ExerciseId, why: '' }]} log={{}} streak={0} onExit={() => go(`exercise/${arg}`, true)} onSet={() => {}} onTimed={id => record((d, t) => addTimed(d, t, id))}
    onHurt={id => { if (inPlan(id)) changePlan(leaveOut(programmes, id, true)) }} />
  if (page === 'welcome') return <Welcome minutes={mins(QUICK, unsteady)} onTry={() => { history.replaceState(null, '', '#/exercise/squat'); coach('squat') }} onCheck={() => go('check', true)} onLook={() => go('today', true)} />
  if (page === 'about') return <Landing returning={returning || !!current} />
  if (page === 'stop') return <Shell tab={tab.current ?? 'today'}><Bar title="Before you move" onBack={() => go('safety', true)} /><main className="page narrow"><h2>Please see a professional first</h2><p>What you ticked needs a person to look at it before you do movement tests.</p>
    <p><b>Get urgent care now</b> for chest pain, fainting, sudden weakness, or new loss of bladder or bowel control. For the others, contact your doctor or physiotherapist.</p>
    <button onClick={() => go('safety', true)}>Change my answers</button></main></Shell>
  if (page === 'safety') return <Shell tab={tab.current ?? 'today'}><Bar title="Before you move" onBack={() => back(tab.current ?? 'today')} /><main className="page narrow safety"><p className="lede">Tick anything that applies to you.</p>
    <fieldset>{FLAGS.map(f => <label key={f}><input type="checkbox" checked={flags.includes(f)} onChange={() => setFlags(toggle(flags, f))} />{f}</label>)}</fieldset>
    <fieldset><label><input type="checkbox" checked={unsteady} onChange={() => setUnsteady(!unsteady)} /><span>I’ve fallen in the past year or often feel unsteady <small>Leaves out the checks done on one leg</small></span></label></fieldset>
    <button className="go" onClick={() => { if (flags.length) return go('stop', true); setSafe(true); if (wanted.current) wanted.current(unsteady); else go('today', true) }}>{flags.length || unsteady ? 'Continue' : 'None of these apply'}</button></main></Shell>

  if (page === 'train' || page === 'workout') return <Workout running={page === 'workout' && safe} onStart={() => guard(() => go('workout', !safe))} onStop={() => go('train', true)} />
  if (page === 'exercises') return <Shell tab="train"><Library /></Shell>
  if ((page === 'exercise' || page === 'coach' || page === 'do') && isExercise(arg)) { const item = inPlan(arg), id = arg as ExerciseId, d = days[now]?.[id]
    return <Shell tab={tab.current ?? (item ? 'today' : 'train')}><ExercisePage key={arg} id={arg} onCoach={() => coach(arg)} onGuide={() => { if (item) go(`do/${arg}`); else guard(() => go(`do/${arg}`, !safe)) }} onBack={() => back(item ? 'today' : 'exercises')}
      plan={item && { why: item.why, done: isDone(id, d), ticked: !!d?.ticked, out: current!.out.includes(id), onTick: () => record((x, t) => tick(x, t, id)), onOut: out => changePlan(leaveOut(programmes, id, out)) }} /></Shell> }
  if (page === 'progress') return <Shell tab="progress"><Progress programmes={programmes} days={days} past={past} onForgetPlan={() => { clearDaily(); setProgrammes([]); setDays({}) }} onForgetChecks={() => { clearVisits(); setPast([]) }} /></Shell>
  if (page === 'report' && results.length) return <Shell tab="check"><ReportView onDaily={daily} hasDaily={!!current} key={results.map(r => r.id + r.quality).join()} results={results} before={before} unsteady={unsteady} onHome={() => go('today')} onCoach={coach} onRedo={x => guard(() => { setRedo(true); setRun(x); go('live') })} /></Shell>
  if (page === 'today' || page === 'session' || page === 'exercise' || page === 'coach' || page === 'do') return <Shell tab="today">{current ? <Today programmes={programmes} days={days} onStart={() => go('session')} /> : <NoPlan minutes={mins(QUICK, unsteady)} onGeneral={() => guard(u => daily(STARTER, u))} />}</Shell>
  return <Shell tab="check"><CheckPage picked={picked} unsteady={unsteady} past={past} hasReport={results.length > 0} onPick={setPicked}
    onStart={() => guard(u => { const ids = idsFor(picked, u); if (!ids.length) return go('check', true); setRedo(false); setResults([]); setRun(ids); go('live', !safe) })} /></Shell>
}
