import { useCallback, useState } from 'react'
import { CHECKS, type CheckId } from '../analysis/checks'
import { buildReport } from '../analysis/findings'
import type { CheckResult } from '../analysis/runner'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached } from '../coach/coach'
import { Coach } from './Coach'
import { ExerciseSteps } from './ExerciseSteps'
import { Figure } from './Figure'
import { clearVisits, saveVisits, visits, type Visit } from './history'
import { SIM } from './camera'
import { Live } from './Live'
import { ReportView } from './ReportView'
import { Workout } from './Workout'
import { addSet, begin, clearDaily, dayOf, due, isDone, leaveOut, loadDays, loadProgrammes, ONE_LEG, planOn, saveDays, saveProgrammes, STARTER, streak, tick, type Days, type Item, type Programme } from '../plan/daily'
import { Today, workoutDays } from './Today'

const FLAGS = ['Chest pain, or dizziness or fainting', 'Surgery, a fracture or a serious injury in the last 3 months', 'New numbness, tingling or weakness in an arm or leg', 'New loss of bladder or bowel control', 'Severe pain, or pain that wakes you at night', 'A doctor has told me not to exercise']
type Region = 'upper' | 'lower'
const GROUPS: { name: string; what: string; ids: CheckId[]; region: Region[]; oneLeg?: boolean }[] = [
  { name: 'Standing', what: 'Shoulder, hip and head position', ids: ['postureFront', 'postureSide'], region: ['upper', 'lower'] },
  { name: 'Squat', what: 'Knees, trunk, heels and weight shift', ids: ['squatFront', 'squatSide'], region: ['lower'] },
  { name: 'Walking', what: 'Step length, evenness, rhythm and lean', ids: ['walk'], region: ['lower'] },
  { name: 'Lunge', what: 'Depth, trunk and left/right difference', ids: ['lungeL', 'lungeR'], region: ['lower'] },
  { name: 'Single-leg squat', what: 'Knee, hip and trunk control', ids: ['slSquatL', 'slSquatR'], region: ['lower'], oneLeg: true },
  { name: 'Overhead reach', what: 'Shoulders and upper back', ids: ['overhead'], region: ['upper'] },
  { name: 'Shoulder rotation', what: 'Outward and inward turn, both sides', ids: ['shoulderRotL', 'shoulderRotR'], region: ['upper'] },
  { name: 'Arms out and up', what: 'Sideways reach, both arms together', ids: ['armsOut'], region: ['upper'] },
  { name: 'Behind the back', what: 'How far each hand reaches up your spine', ids: ['handBack'], region: ['upper'] },
  { name: 'Neck', what: 'Side bend, both ways', ids: ['neck'], region: ['upper'] },
  { name: 'Spine', what: 'Side bend and forward bend', ids: ['sideBend', 'fold'], region: ['upper', 'lower'] },
  { name: 'Hamstrings', what: 'Knee straightening, on a chair', ids: ['hamL', 'hamR'], region: ['lower'] },
  { name: 'Hip rotation', what: 'Outward and inward turn, on a chair', ids: ['hipRotL', 'hipRotR'], region: ['lower'] },
  { name: 'Front of hips', what: 'Hip flexor tightness, both sides', ids: ['hipExtL', 'hipExtR'], region: ['lower'], oneLeg: true },
  { name: 'Ankle bend', what: 'Calf and ankle stiffness, both sides', ids: ['ankleL', 'ankleR'], region: ['lower'] },
  { name: 'Balance', what: 'Single-leg control, both sides', ids: ['balanceL', 'balanceR'], region: ['lower'], oneLeg: true },
]
type Screen = 'home' | 'safety' | 'stop' | 'choose' | 'live' | 'report' | 'practise' | 'coach' | 'workout' | 'today' | 'starter'

export function App() {
  const [exercise, setExercise] = useState<ExerciseId>('gobletSquat')
  const [from, setFrom] = useState<'report' | 'practise' | 'today'>('practise')
  const [aim, setAim] = useState<'choose' | 'practise' | 'workout' | 'starter'>('choose')
  const [screen, setScreen] = useState<Screen>('home')
  const [flags, setFlags] = useState<string[]>([])
  // A simulated run never reads or changes the real plan.
  const [programmes, setProgrammes] = useState<Programme[]>(() => (SIM ? [] : loadProgrammes()))
  const [days, setDays] = useState<Days>(() => (SIM ? {} : loadDays()))
  const [unsteady, setUnsteady] = useState(() => programmes.at(-1)?.unsteady ?? false)
  const [picked, setPicked] = useState<string[]>(GROUPS.map(g => g.name))
  const [run, setRun] = useState<CheckId[]>([])
  const [results, setResults] = useState<CheckResult[]>([])
  const [before, setBefore] = useState<Visit>()
  const [past, setPast] = useState(visits)
  const [redo, setRedo] = useState(false)

  const go = (s: Screen) => { setScreen(s); scrollTo(0, 0) }
  const allowed = GROUPS.filter(g => !(unsteady && g.oneLeg))
  const ids = CHECKS.map(c => c.id).filter(id => allowed.some(g => picked.includes(g.name) && g.ids.includes(id)))
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x])

  const done = useCallback((r: CheckResult[]) => {
    const merged = [...results.filter(o => !r.some(n => n.id === o.id)), ...r]
    setResults(merged)
    if (!SIM) {
      const old = visits(), earlier = redo ? old.slice(0, -1) : old, numbers = buildReport(merged).numbers
      setBefore(earlier.at(-1))
      const next = Object.keys(numbers).length ? [...earlier, { date: new Date().toISOString(), numbers }] : old
      saveVisits(next); setPast(next)
    }
    setScreen('report'); scrollTo(0, 0)
  }, [results, redo])
  const exit = useCallback(() => { setScreen(redo ? 'report' : 'home') }, [redo])

  const changePlan = (p: Programme[]) => { setProgrammes(p); if (!SIM) saveProgrammes(p) }
  // Another tab may have added sets, so start from what is stored.
  const record = (f: (d: Days, today: string) => Days) => { const d = f(SIM ? days : { ...days, ...loadDays() }, dayOf(new Date())); setDays(d); if (!SIM) saveDays(d) }
  const daily = (items: Item[]) => { changePlan(begin(programmes, items, dayOf(new Date()), unsteady)); go('today') }
  const check = () => { setAim('choose'); go('safety') }
  const now = dayOf(new Date()), current = planOn(programmes, now), todo = due(programmes, now)

  const coach = (id: ExerciseId, back: 'report' | 'practise' | 'today') => { setExercise(id); setFrom(back); go('coach') }
  if (screen === 'coach') return <Coach id={exercise} unsteady={unsteady && ONE_LEG.includes(exercise)} onExit={() => go(from)}
    onSet={(side, sum) => record((d, t) => addSet(d, t, exercise, side, sum))} onHurt={() => { if (current?.items.some(i => i.id === exercise)) changePlan(leaveOut(programmes, exercise, true)) }} />
  if (screen === 'today' && current) return <Today programmes={programmes} days={days} past={past} onCoach={x => coach(x, 'today')} onTick={x => record((d, t) => tick(d, t, x))} onLeaveOut={(x, out) => changePlan(leaveOut(programmes, x, out))} onCheck={check} onExit={() => go('home')} onDelete={() => { clearDaily(); setProgrammes([]); setDays({}); go('home') }} />
  if (screen === 'live') return <Live ids={run} onDone={done} onExit={exit} />
  if (screen === 'report') return <ReportView onDaily={daily} hasDaily={!!current} key={results.map(r => r.id + r.quality).join()} results={results} before={before} onHome={() => go('home')} onCoach={x => coach(x, 'report')} onRedo={x => { setRedo(true); setRun(x); go('live') }} />
  if (screen === 'stop') return <main className="narrow"><h1>Please see a professional first</h1><p>What you ticked needs a person to look at it before you do movement tests.</p>
    <p><b>Get urgent care now</b> for chest pain, fainting, sudden weakness, or new loss of bladder or bowel control. For the others, contact your doctor or physiotherapist.</p>
    <button onClick={() => go('safety')}>Change my answers</button></main>
  if (screen === 'safety') return <main className="narrow"><h1>Before you move</h1><p>Tick anything that applies to you.</p>
    <fieldset>{FLAGS.map(f => <label key={f}><input type="checkbox" checked={flags.includes(f)} onChange={() => setFlags(toggle(flags, f))} />{f}</label>)}</fieldset>
    <fieldset><label><input type="checkbox" checked={unsteady} onChange={() => setUnsteady(!unsteady)} /><span>I’ve fallen in the past year or often feel unsteady <small>Leaves out the checks done on one leg</small></span></label></fieldset>
    <button className="primary" onClick={() => go(flags.length ? 'stop' : aim)}>{flags.length || unsteady ? 'Continue' : 'None of these apply'}</button><button onClick={() => go('home')}>Back</button></main>
  if (screen === 'starter') return <main className="narrow"><h1>Start a daily plan</h1><p>The best plan comes from a body check, because it’s built around what’s stiff or uneven for you. You can also start with a gentle general plan now, and swap it after a check.</p>
    <button className="primary" onClick={() => go('choose')}>Do a body check first</button><button onClick={() => daily(STARTER)}>Start the general plan</button><button onClick={() => go('home')}>Back</button></main>
  if (screen === 'workout') return <Workout onExit={() => go('home')} />
  if (screen === 'practise') {
    const all = (Object.keys(EXERCISES) as ExerciseId[]).filter(x => !(unsteady && ONE_LEG.includes(x)))
    return <main className="narrow"><h1>Practise an exercise</h1><p>Pick one and do it on camera. The app counts, watches your form and tells you what to fix. If you haven’t done a check yet, start there to find out which ones suit you.</p>
      <ul className="plan">{all.filter(isCoached).map(x => <li key={x}><details><summary><span><b>{EXERCISES[x].name}</b><small>{EXERCISES[x].kind}. {EXERCISES[x].dose}</small></span></summary><ExerciseSteps id={x} /></details><button className="primary" onClick={() => coach(x, 'practise')} aria-label={`Coach me through ${EXERCISES[x].name}`}>Coach me</button></li>)}</ul>
      <h2>Without form checking</h2><p className="quiet">These are done lying down, close to a wall or with small movements the camera can’t judge fairly. Follow the steps instead.</p>
      <ul className="plan">{all.filter(x => !isCoached(x)).map(x => <li key={x}><details><summary><span><b>{EXERCISES[x].name}</b><small>{EXERCISES[x].kind}. {EXERCISES[x].dose}</small></span></summary><ExerciseSteps id={x} /></details></li>)}</ul>
      <button onClick={() => go('home')}>Back</button></main>
  }
  if (screen === 'choose') return <main className="narrow"><h1>Pick your checks</h1><p>More checks give better answers, because each one helps explain the others. You can also split them over two sessions.</p>
    <div className="presets">{([['Full body', undefined], ['Upper body', 'upper'], ['Lower body', 'lower']] as const).map(([n, r]) => { const names = GROUPS.filter(g => !r || g.region.includes(r)).map(g => g.name); const on = names.length === picked.length && names.every(x => picked.includes(x))
      return <button key={n} aria-pressed={on} onClick={() => setPicked(names)}>{n}</button> })}<span aria-live="polite">{ids.length ? `About ${Math.max(1, Math.round(ids.length * 0.5))} min` : 'Nothing picked'}</span></div>
    <fieldset className="grid">{allowed.map(g => <label key={g.name}><input type="checkbox" checked={picked.includes(g.name)} onChange={() => setPicked(toggle(picked, g.name))} /><span>{g.name}<small>{g.what}</small></span></label>)}</fieldset>
    <h2>Set up your space</h2>
    <ul><li>Stand your device upright and level, around hip height.</li><li>Stand 2 to 3 metres back so your whole body shows.</li>{ids.some(i => /^(ham|hipRot|balance|hipExt|lunge|slSquat)/.test(i)) && <li>Keep a sturdy chair nearby, to sit on and to hold.</li>}<li>Wear fitted clothes, with light in front of you.</li><li>Turn your sound up. A voice guides you, so you won’t need to touch the screen.</li></ul>
    <button className="primary" disabled={!ids.length} onClick={() => { setRedo(false); setResults([]); setRun(ids); go('live') }}>{SIM ? 'Start simulation' : 'Turn on camera and start'}</button><button onClick={() => go('safety')}>Back</button></main>

  return <main className="home">
    <div className="pitch"><p className="brand"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" />Plumbline</p>
      <h1>See how your body moves</h1>
      <p>Do a few simple movements in front of your camera. Plumbline measures your joints, shows what looks stiff or uneven, and gives you exercises to work on it. It can also coach your workout: counting reps, correcting form and timing your rest.</p>
      {current && <div className="card"><p><b>{!todo.length ? 'Rest day' : `Today: ${todo.filter(i => isDone(i.id, days[now]?.[i.id])).length} of ${todo.length} done`}</b><small>{streak(programmes, days, workoutDays(), now).now}-day streak</small></p><button className="primary" onClick={() => go('today')}>Open today’s plan</button></div>}
      <button className={current ? '' : 'primary'} onClick={check}>Start a check</button> {!current && <><button onClick={() => { setAim('starter'); go('safety') }}>Start a daily plan</button> </>}<button onClick={() => { setAim('workout'); go('safety') }}>Start a workout</button> <button onClick={() => { setAim('practise'); go('safety') }}>Practise an exercise</button>
      <p className="quiet">Your video is analysed on this device. It is never uploaded or saved.</p>
      {past.length > 0 && <p className="quiet">Last check: {new Date(past.at(-1)!.date).toLocaleDateString()}. <button className="link" onClick={() => { if (confirm('Delete all saved results from this device?')) { clearVisits(); setPast([]) } }}>Delete saved results</button></p>}
    </div>
    <Figure id="squatSide" label="A figure squatting beside a vertical plumb line" />
  </main>
}
