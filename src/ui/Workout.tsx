import { toneOf } from './tone'
import { useEffect, useRef, useState } from 'react'
import { COACHED, type SetSummary } from '../coach/coach'
import type { Trace } from '../coach/feedback'
import { advice, clamp, IDS, lastTime, loadPlan, removeSession, savePlan, saveSession, sessions, setText, type Choice, type LoggedSet, type Plan, type Session } from '../workout/log'
import { MOVES, type MoveId } from '../workout/moves'
import { SIM } from './camera'
import { CoachStage } from './Coach'
import { Thumb } from './ExerciseRow'
import { ExerciseSteps } from './ExerciseSteps'
import { Figure, likeOf } from './Figure'
import { TrainHead } from './Library'
import { Shell } from './Shell'
import { Scene3D } from './Stage'
import { list } from './Today'
import { Voice } from './voice'
import { WrongReport } from './WrongReport'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const of = (id: MoveId, n: number) => `${n}${MOVES[id].unit === 's' ? ' s' : n === 1 ? ' rep' : ' reps'}`

/** Minus, value, plus: easier than a keyboard with tired hands. */
function Stepper({ label, value, step, min, max, unit = '', onChange }: { label: string; value: number; step: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const go = (d: number) => onChange(clamp(Math.round((value + d) * 100) / 100, min, max))
  return <div className="stepper" role="group" aria-label={label}><span>{label}</span><div>
    <button onClick={() => go(-step)} disabled={value <= min} aria-label={`Less: ${label}`}>−</button><output>{value}{unit}</output>
    <button onClick={() => go(step)} disabled={value >= max} aria-label={`More: ${label}`}>+</button></div></div>
}

export function Workout({ running, onStart, onStop }: { running: boolean; onStart: () => void; onStop: () => void }) {
  const [plan, setPlan] = useState<Plan>(loadPlan)
  const [log, setLog] = useState<Session[]>(sessions)
  const [finished, setFinished] = useState<LoggedSet[] | null>(null)
  const change = (p: Plan) => { setPlan(p); savePlan(p) }
  const edit = (id: MoveId, c: Partial<Choice>) => change({ ...plan, moves: { ...plan.moves, [id]: { ...plan.moves[id], ...c } } })
  const picked = IDS.filter(id => plan.moves[id].on), total = picked.reduce((n, id) => n + plan.moves[id].sets, 0)
  const minutes = Math.round((picked.reduce((n, id) => n + plan.moves[id].sets * (MOVES[id].unit === 's' ? plan.moves[id].target : plan.moves[id].target * 4), 0) + Math.max(0, total - 1) * plan.rest + total * 15) / 60)

  if (running && picked.length) return <Running plan={plan} order={picked} onWeight={(id, weight) => edit(id, { weight })} onDone={s => { setLog(sessions()); setFinished(s); onStop() }} />
  if (finished) return <Shell tab="train"><main className="page"><h1>{finished.length ? 'Workout done' : 'No sets recorded'}</h1>
    {finished.length > 0 ? <><Table sets={finished} />{SIM && <p className="quiet">Simulated workouts aren’t saved.</p>}
      <h2>Next time</h2><ul>{IDS.filter(id => finished.some(s => s.move === id)).map(id => <li key={id}><b>{MOVES[id].name}.</b> {advice(id, finished.filter(s => s.move === id)) || 'Try again with a clearer view.'}</li>)}</ul></> : <p>You ended before finishing a set.</p>}
    <button className="primary" onClick={() => { setFinished(null); scrollTo(0, 0) }}>Done</button></main></Shell>

  const lineup = picked.slice(0, 3)
  return <Shell tab="train"><main className="page train"><TrainHead on="train" /><Scene3D className={`${toneOf(lineup[0] ?? 'squat')} lineup`}><div className="cast" aria-hidden="true">{(lineup.length ? lineup : ['squat' as MoveId]).map((id, i) => <Figure still key={id} who={i % 2 ? 'woman' : 'man'} id={likeOf(id)} exercise={id} label="" />)}</div>
      <div className="herotext"><h2>{picked.length ? list(picked.slice(0, 3).map(id => MOVES[id].name.replace('-', '\u2011'))) + (picked.length > 3 ? ` +${picked.length - 3}` : '') : 'Pick your exercises'}</h2><p>{picked.length ? `${total} set${total === 1 ? '' : 's'}, about ${minutes} min. Hands free: it counts, corrects and times your rest.` : 'Switch on at least one below.'}</p><button className="go" disabled={!picked.length} onClick={onStart}>{SIM ? 'Start simulation' : 'Start workout'}</button></div></Scene3D>
    <div className="build"><ul className="moves">{IDS.map(id => { const m = MOVES[id], c = plan.moves[id], last = lastTime(log, id); return <li key={id} className={c.on ? 'on' : ''}>
      <label><Thumb id={id} /><span><b>{m.name}</b><small>{c.on ? `${c.sets} × ${c.target}${m.unit === 's' ? ' s' : ''}${m.weighted && c.weight ? `, ${c.weight} ${plan.unit}` : ''}` : m.needs}</small></span><input type="checkbox" className="switch" checked={c.on} onChange={() => edit(id, { on: !c.on })} /></label>
      {c.on && <details><summary>Adjust and see how</summary><div className="row"><Stepper label="Sets" value={c.sets} step={1} min={1} max={8} onChange={sets => edit(id, { sets })} />
        <Stepper label={m.unit === 's' ? 'Hold' : 'Reps'} value={c.target} step={m.unit === 's' ? 5 : 1} min={m.unit === 's' ? 10 : 3} max={m.unit === 's' ? 180 : 20} unit={m.unit === 's' ? ' s' : ''} onChange={target => edit(id, { target })} />
        {m.weighted && <Stepper label="Weight" value={c.weight} step={plan.unit === 'kg' ? 1 : 2.5} min={0} max={500} unit={` ${plan.unit}`} onChange={weight => edit(id, { weight })} />}</div>
        {last && <p className="quiet"><b>{day(last.date)}:</b> {last.sets.map(setText).join(', ')}. {advice(id, last.sets)}</p>}
        <ExerciseSteps id={id} /><p className="quiet"><b>The camera can’t check everything.</b> {COACHED[id]!.blind}</p></details>}</li> })}</ul>
    <div className="row settings tile"><Stepper label="Rest between sets" value={plan.rest} step={15} min={15} max={300} unit=" s" onChange={rest => change({ ...plan, rest })} />
      <div className="stepper" role="group" aria-label="Weight unit"><span>Weight unit</span><div className="presets">{(['kg', 'lb'] as const).map(u => <button key={u} aria-pressed={plan.unit === u} onClick={() => u !== plan.unit && change({ ...plan, unit: u, moves: Object.fromEntries(IDS.map(id => [id, { ...plan.moves[id], weight: u === 'lb' ? Math.round(plan.moves[id].weight * 2.205 / 2.5) * 2.5 : Math.round(plan.moves[id].weight / 2.205) }])) as Plan['moves'] })}>{u}</button>)}</div></div></div>
    <h2>Before you start</h2>
    <ul><li>Warm up for 5 minutes, and do a light set first.</li><li>Pick a weight you could lift 2 or 3 more times than your target.</li><li>For heavy lifts use safety bars or a spotter. This app can’t catch a bar or tell you a lift is safe.</li><li>Set the camera 2 to 3 metres away with only you in the picture.</li></ul>
    {log.length > 0 && <><h2>Your log</h2>{[...log].reverse().slice(0, 20).map(s => <details key={s.date} className="past"><summary>{day(s.date)}, {s.sets.length} set{s.sets.length > 1 ? 's' : ''}</summary><Table sets={s.sets} />
      <button onClick={() => { if (confirm('Delete this workout from your log?')) setLog(removeSession(s.date)) }}>Delete</button></details>)}<p className="quiet">Your log stays on this device.</p></>}</div>
  </main></Shell>
}

const Table = ({ sets }: { sets: LoggedSet[] }) => <table><thead><tr><th>Exercise</th><th>Counted</th><th>Not counted</th></tr></thead><tbody>{sets.map((s, i) => <tr key={i}><td>{MOVES[s.move].name}</td><td>{setText(s)}</td><td>{s.missed ?? '–'}{s.missed != null && MOVES[s.move].unit === 's' ? ' s' : ''}</td></tr>)}</tbody></table>

/** Runs the sets in order with a timed rest between them, saving after every set. */
function Running({ plan, order, onWeight, onDone }: { onWeight: (id: MoveId, w: number) => void; plan: Plan; order: MoveId[]; onDone: (s: LoggedSet[]) => void }) {
  const [queue, setQueue] = useState(() => order.flatMap(id => Array.from({ length: plan.moves[id].sets }, (_, i) => ({ id, n: i + 1 }))))
  const [turn, setTurn] = useState(0)
  const [done, setDone] = useState<LoggedSet[]>([])
  const [last, setLast] = useState<{ sum: SetSummary; trace: Trace; at: number | null } | null>(null) // set while resting; `at` is where it sits in the log
  const [held, setHeld] = useState(false) // the rest waits while a report is written
  const [until, setUntil] = useState(0), [left, setLeft] = useState(0)
  const [weights, setWeights] = useState(() => Object.fromEntries(IDS.map(id => [id, plan.moves[id].weight])) as Record<MoveId, number>)
  const voice = useRef(new Voice()), date = useRef(new Date().toISOString()), warned = useRef(false)
  const now = queue[turn], m = MOVES[now.id], next = queue[turn + 1], resting = !!last

  const keep = (sets: LoggedSet[]) => { setDone(sets); if (!SIM && sets.length) saveSession({ date: date.current, sets }) }
  const hold = (on: boolean) => { setHeld(on); if (!on) setUntil(Date.now() + left * 1000) }
  const start = () => { setHeld(false); setLast(null); setTurn(turn + 1) }
  const rest = (sum: SetSummary, trace: Trace) => {
    const at = sum.done || sum.missed ? done.length : null
    const sets = sum.done || sum.missed ? [...done, { move: now.id, done: sum.done, target: sum.target, missed: sum.missed, weight: m.weighted ? weights[now.id] : 0, unit: plan.unit }] : done
    keep(sets)
    const tip = !sum.done && !sum.missed ? 'I couldn’t see that set.' : `${sum.well ?? ''} ${sum.tips[0]?.tip ?? 'Good form.'}`
    if (!next) voice.current.say(`${sum.done ? `${of(now.id, sum.done).replace(' s', ' seconds')}. ` : ''}${tip} That was the last set.`)
    else { voice.current.say(`${sum.done ? `${sum.done}. ` : ''}${tip} Rest for ${plan.rest} seconds.`); warned.current = false; setLeft(plan.rest); setUntil(Date.now() + plan.rest * 1000) }
    setLast({ sum, trace, at })
  }
  const begin = useRef(start); begin.current = start
  useEffect(() => {
    if (!resting || !next || held) return
    const t = setInterval(() => {
      const l = Math.ceil((until - Date.now()) / 1000)
      setLeft(Math.max(0, l))
      if (l <= 10 && l > 0 && !warned.current) { warned.current = true; voice.current.say(`10 seconds. Next: ${MOVES[next.id].name}.`) }
      if (l <= 0) { clearInterval(t); begin.current() }
    }, 200)
    return () => clearInterval(t)
  }, [resting, next, until, held])

  const fix = (c: Partial<LoggedSet>) => { if (last?.at != null) keep(done.map((s, i) => (i === last.at ? { ...s, ...c } : s))) }
  const drop = () => { // leave out what hurts, carry on with the rest
    const rest = queue.filter((q, i) => i <= turn || q.id !== now.id)
    if (rest.length > turn + 1) { setQueue(rest); setTurn(turn + 1) } else onDone(done)
  }
  const mine = last?.at != null ? done[last.at] : null, sets = queue.filter(q => q.id === now.id).length

  return <CoachStage set={{ id: now.id, side: 'L', loaded: m.weighted && weights[now.id] > 0, target: plan.moves[now.id].target, intro: now.n === 1 ? 9000 : 2500, say: now.n === 1 ? undefined : `Set ${now.n}. Get into position.` }} turn={turn} voice={voice}
    step={`Set ${now.n} of ${sets}, ${of(now.id, plan.moves[now.id].target)}${m.weighted && weights[now.id] ? `, ${weights[now.id]} ${plan.unit}` : ''}`}
    onEnd={rest} onExit={() => onDone(done)}
    hurt={back => <><h2>Stop there and rest</h2><p>Leave {m.name.toLowerCase()} out for now. If the pain is sharp, or doesn’t settle, stop the workout and see a physiotherapist or doctor.</p>
      <button className="primary" onClick={() => onDone(done)}>End the workout</button>{queue.slice(turn + 1).some(q => q.id !== now.id) && <button onClick={() => { back(); drop() }}>Skip to the next exercise</button>}<button onClick={back}>Pressed by mistake</button></>}
    overlay={last && <>
      {next ? <div className="resthead"><h1>Rest</h1><p className="clock" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p></div> : <h1>Last set done</h1>}
      <p>{mine ? <><b>{m.name}, set {now.n}:</b> {of(now.id, mine.done)} counted{last.sum.missed ? `, ${last.sum.missed}${m.unit === 's' ? ' s' : ''} not counted` : ''}. {last.sum.well}</> : <>I couldn’t see that set, so it isn’t in your log. Check that your whole body is in the picture.</>}</p>
      {mine && <p><b>Next set:</b> {last.sum.tips[0]?.tip ?? 'Same again. Nothing the camera can see needed correcting.'}{last.sum.easier && ` Still hard? ${last.sum.easier}`}</p>}
      {mine && <div className="row"><Stepper label="Counted" value={mine.done} step={1} min={0} max={300} unit={m.unit === 's' ? ' s' : ''} onChange={v => fix({ done: v })} />
        {m.weighted && <Stepper label="Weight used" value={mine.weight} step={plan.unit === 'kg' ? 1 : 2.5} min={0} max={500} unit={` ${plan.unit}`} onChange={v => { fix({ weight: v }); setWeights({ ...weights, [now.id]: v }); onWeight(now.id, v) }} />}</div>}
      <WrongReport key={turn} name={m.name} sets={[{ side: '', sum: last.sum, trace: last.trace }]} onOpen={hold} />
      {next && <p><b>Next:</b> {MOVES[next.id].name}, set {next.n}, {of(next.id, plan.moves[next.id].target)}{MOVES[next.id].weighted && weights[next.id] ? ` at ${weights[next.id]} ${plan.unit}` : ''}</p>}
      <div className="row">{next ? <><button className="primary" onClick={start}>Start next set now</button><button onClick={() => { warned.current = false; setUntil(until + 30000); setLeft(left + 30) }}>Add 30 s</button><button onClick={() => onDone(done)}>End workout</button></> : <button className="primary" onClick={() => onDone(done)}>See summary</button>}</div></>} />
}
