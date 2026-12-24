import { Bar } from './Bar'
import { useEffect, useRef, useState } from 'react'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { isCoached, type SetSummary } from '../coach/coach'
import type { Trace } from '../coach/feedback'
import type { Side } from '../pose/types'
import { gearFor, restBefore, stepsFor, type Step } from '../plan/dose'
import { minutes, setsDone, type Done, type Item } from '../plan/daily'
import { SIM } from './camera'
import { CoachStage } from './Coach'
import { doseOf, Thumb } from './ExerciseRow'
import { Figure, likeOf } from './Figure'
import { GuideStage } from './GuideStage'
import { SetReview, type DoneSet } from './SetReview'
import { Shell } from './Shell'
import { Scene3D, worked } from './Stage'
import { list } from './Today'
import { Voice } from './voice'
import { WrongReport } from './WrongReport'

type Played = DoneSet & { trace: Trace }
interface Tally { ids: ExerciseId[]; good: number; tried: number; from: number }

/** Today's plan from start to finish: one button, then hands free. The camera coaches what it can and a voice leads the rest. */
export function Session({ items, log, streak, alone, onSet, onTimed, onHurt, onExit }: { items: Item[]; log: Partial<Record<ExerciseId, Done>>; streak: number; /** One exercise on its own, not the day's plan. */ alone?: boolean; onSet: (id: ExerciseId, side: Side, sum: SetSummary, easy: boolean) => void; onTimed: (id: ExerciseId) => void; onHurt: (id: ExerciseId) => void; onExit: () => void }) {
  const [steps, setSteps] = useState<Step[] | null>(() => (alone ? stepsFor(items.map(i => i.id), () => 0) : null)), [skip, setSkip] = useState<ExerciseId[]>([]), [finished, setFinished] = useState<Tally | null>(null)
  const todo = items.filter(i => setsDone(i.id, log[i.id]) < stepsFor([i.id], () => 0).at(-1)!.of), going = todo.filter(i => !skip.includes(i.id)), ids = going.map(i => i.id), gear = gearFor(ids), eyes = ids.filter(isCoached).length

  if (finished) return <Shell tab="today"><Bar title={alone ? 'Exercise' : 'Today'} /><main className="page finish"><Scene3D className="tone t-trunk hero">
      <Figure spin id="postureFront" muscles={worked(finished.ids).muscles} label="A 3D person with the muscles you used lit up" />
      <div className="herotext"><h2>{!finished.ids.length ? 'Stopped early' : alone ? 'Well done' : 'Session done'}</h2>{finished.ids.length ? <><p>{streak > 0 ? `${streak} day${streak === 1 ? '' : 's'} in a row. ` : ''}You worked your {list(worked(finished.ids).names.slice(0, 4))}.</p></> : <><p>That’s fine. You ended before finishing a set. {alone ? '' : 'Your plan is still here when you want it.'}</p></>}
        <button className="go" onClick={onExit}>{alone ? 'Done' : 'Back to today'}</button></div></Scene3D>
    {finished.ids.length > 0 && <><dl className="stats"><div><dt>Exercises</dt><dd>{finished.ids.length}</dd></div><div><dt>Minutes</dt><dd>{Math.max(1, Math.round((Date.now() - finished.from) / 60000))}</dd></div>{finished.tried > 0 && <div><dt>Reps in good form</dt><dd>{finished.good}<small>of {finished.tried} tried</small></dd></div>}</dl>
      {SIM && <p className="quiet">Simulated sessions aren’t saved.</p>}</>}</main></Shell>
  if (steps) return <Run steps={steps} onSet={onSet} onTimed={onTimed} onHurt={onHurt} onDone={setFinished} />

  return <Shell tab="today"><Bar title="Get ready" onBack={onExit} /><main className="page ready">
    <ul className="moves">{[...new Set(stepsFor(todo.map(i => i.id), () => 0).map(s => s.id))].map(id => <li key={id} className={skip.includes(id) ? '' : 'on'}><label><Thumb id={id} /><span><b>{EXERCISES[id].name}</b><small>{doseOf(id)}{isCoached(id) ? '' : ', on a timer'}</small></span><input type="checkbox" className="switch" checked={!skip.includes(id)} onChange={() => setSkip(skip.includes(id) ? skip.filter(x => x !== id) : [...skip, id])} /></label></li>)}</ul>
    <aside className="side">{gear.length > 0 && <section className="tile missing"><h2>Missing something?</h2><p>Switch that exercise off. The rest of your session stays the same.</p></section>}
      {eyes > 0 && <section className="tile"><h2>What to expect</h2><p>Start once, then just listen. {eyes === ids.length ? 'The camera coaches every exercise.' : `The camera coaches the first ${eyes === 1 ? 'one' : eyes}. After that, a voice and a timer lead the rest.`}</p></section>}</aside>
    <div className="startbar"><p>{ids.length ? `${eyes ? 'Phone or laptop upright, at hip height, 2 to 3 m away. ' : ''}${gear.length ? `You need ${list(gear)}.` : 'No equipment needed.'}` : todo.length ? 'You’ve switched everything off.' : 'Everything is done for today.'}</p>
      <button className="go" disabled={!ids.length} onClick={() => setSteps(stepsFor(ids, id => setsDone(id, log[id])))}>{SIM ? 'Start simulation' : 'Start'}{ids.length > 0 && `, about ${minutes(going)} min`}</button></div></main></Shell>
}

/** Plays the steps in order, resting between sets, and records each set as it ends. */
function Run({ steps, onSet, onTimed, onHurt, onDone }: { steps: Step[]; onSet: (id: ExerciseId, side: Side, sum: SetSummary, easy: boolean) => void; onTimed: (id: ExerciseId) => void; onHurt: (id: ExerciseId) => void; onDone: (t: Tally) => void }) {
  const [queue, setQueue] = useState(steps), [turn, setTurn] = useState(0), [resting, setResting] = useState(false), [left, setLeft] = useState(0), [held, setHeld] = useState(false)
  const [sets, setSets] = useState<Played[]>([]) // of the exercise being done
  const [easy, setEasy] = useState<ExerciseId[]>([]) // on the easier version from now on
  const voice = useRef(new Voice()), tally = useRef<Tally>({ ids: [], good: 0, tried: 0, from: Date.now() }), until = useRef(0), warned = useRef(false)
  const now = queue[turn], next = queue[turn + 1] as Step | undefined, x = EXERCISES[now.id], gentle = easy.includes(now.id), parts = queue.filter(q => q.id === now.id && q.n === now.n).length
  const did = () => { if (!tally.current.ids.includes(now.id)) tally.current.ids = [...tally.current.ids, now.id] }
  const finish = () => onDone(tally.current)
  const go = () => { setResting(false); setHeld(false); if (next?.id !== now.id) setSets([]); setTurn(turn + 1) }
  const rest = (feedback: string) => {
    if (!next) { voice.current.say(`${feedback} That was the last one. Well done.`); setResting(true); return }
    const secs = restBefore(now, next), gear = next.id !== now.id ? gearFor([next.id])[0] : undefined
    voice.current.say(`${feedback} Rest. ${next.id === now.id ? '' : `Next is ${EXERCISES[next.id].name}.${gear ? ` You need ${gear}.` : ''}`}${now.coached && !next.coached ? ' The camera part is done. Bring your phone closer, so you can see and hear it.' : ''}`)
    warned.current = false; until.current = Date.now() + secs * 1000; setLeft(secs); setResting(true)
  }
  const judged = (sum: SetSummary, trace: Trace) => {
    const all = [...sets, { side: parts > 1 ? (now.side === 'L' ? 'left' : 'right') : '', sum, trace }], mine = all.slice(-parts)
    setSets(all); onSet(now.id, now.side, sum, gentle)
    if (sum.done + sum.missed) { did(); if (sum.mode === 'reps') { tally.current.good += sum.done; tally.current.tried += sum.done + sum.missed } }
    if (!now.ends) { setTurn(turn + 1); return }
    // Nothing counted: the next set is the easier version, without anyone having to ask.
    const none = mine.every(s => !s.sum.done) && mine.some(s => s.sum.missed)
    if (none && !gentle) setEasy([...easy, now.id])
    const tip = mine.flatMap(s => s.sum.tips)[0]?.tip
    rest(mine.every(s => !s.sum.done && !s.sum.missed) ? 'I couldn’t see that set.' : none && !gentle && next?.id === now.id ? `Let’s make the next set easier. ${sum.easier ?? ''}` : tip ?? 'Good form.')
  }
  const begin = useRef(go); begin.current = go
  useEffect(() => {
    if (!resting || !next || held) return
    const t = setInterval(() => {
      if (document.hidden) return
      const l = Math.ceil((until.current - Date.now()) / 1000); setLeft(Math.max(0, l))
      if (l <= 0) { clearInterval(t); begin.current() }
      else if (l <= 10 && !warned.current) { warned.current = true; voice.current.say(`10 seconds. ${EXERCISES[next.id].name}.`) }
    }, 200)
    return () => clearInterval(t)
  }, [resting, next, held])

  const hurt = (back: () => void) => <><h2>Stop there and rest</h2><p>I’ve stopped {x.name.toLowerCase()}. If the pain is sharp, or doesn’t settle, see a physiotherapist or doctor before you try it again.</p>
    {queue.slice(turn + 1).some(q => q.id !== now.id) && <button className="primary" onClick={() => { onHurt(now.id); setQueue(queue.filter((q, i) => i <= turn || q.id !== now.id)); setSets([]); back(); setTurn(turn + 1) }}>Leave it out and carry on</button>}
    <button onClick={() => { onHurt(now.id); finish() }}>Leave it out and stop for today</button><button onClick={back}>Pressed by mistake</button></>
  const mine = sets.slice(-parts), overlay = resting && <>
    {next ? <><div className="resthead"><h1>Rest</h1><p className="clock" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p></div>
      <div className="upnext"><Figure still id={likeOf(next.id)} exercise={next.id} label="" /><p><small>Next</small><b>{EXERCISES[next.id].name}</b><span>{easy.includes(next.id) ? 'Easier version, set' : 'Set'} {next.n} of {next.of}{next.id !== now.id && gearFor([next.id])[0] ? `. You need ${gearFor([next.id])[0]}` : ''}</span></p></div>
      {now.coached && !next.coached && <p>The camera part is done. Bring your phone closer, so you can see and hear it.</p>}
      <div className="nexts"><button className="go" onClick={go}>Start now</button><div className="row"><button onClick={() => { warned.current = false; until.current += 30000; setLeft(left + 30) }}>Add 30 s</button><button onClick={finish}>End session</button></div></div></>
      : <><h1>That was the last one</h1><button className="go" onClick={finish}>See how it went</button></>}
    {now.coached && mine.length > 0 && <div className="last"><SetReview small sets={sets} now={parts} stuck={easy.includes(now.id) && mine.every(s => !s.sum.done)} />
      <WrongReport key={turn} name={x.name} sets={mine} onOpen={on => { setHeld(on); if (!on) until.current = Date.now() + left * 1000 }} /></div>}</>
  const side = parts > 1 ? `${now.side === 'L' ? 'Left' : 'Right'} side, ` : ''
  if (!now.coached) return <GuideStage key="guide" id={now.id} n={now.n} of={now.of} turn={turn} overlay={overlay} voice={voice} hurt={hurt} onExit={finish} onEnd={() => { did(); onTimed(now.id); rest('Done. Relax.') }} />
  return <CoachStage key="coach" set={{ id: now.id, side: now.side, gentle, intro: now.n === 1 ? 9000 : 5000, say: now.n > 1 && !gentle ? `${side}set ${now.n}. Get into position.` : undefined }} turn={turn} voice={voice} overlay={overlay} hurt={hurt} onEnd={judged} onExit={finish}
    step={`${gentle ? 'Easier version, ' : ''}${side ? side.toLowerCase() : ''}set ${now.n} of ${now.of}`.replace(/^./, c => c.toUpperCase())} />
}
