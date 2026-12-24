import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { INFO, type CoachId } from '../workout/moves'
import { CheckRunner, type Status } from '../analysis/runner'
import { COACHED, makeCoach, type SetSummary } from '../coach/coach'
import { tracer, type Trace } from '../coach/feedback'
import { simulateExercise } from '../coach/sim'
import { drawBody, LIVE_STYLE } from '../pose/draw'
import { FrameSmoother } from '../pose/oneEuro'
import type { Frame, Side } from '../pose/types'
import { PauseMenu } from './PauseMenu'
import { SetReview, tipsOf, wentWell, type DoneSet } from './SetReview'
import { drawTracked, SIM, useCamera } from './camera'
import { Figure } from './Figure'
import { Tracker } from './Tracker'
import { Voice } from './voice'
import { WrongReport } from './WrongReport'

export interface StageSet { id: CoachId; side: Side; target?: number; /** They entered a weight. */ loaded?: boolean; /** The easier version. */ gentle?: boolean; /** Milliseconds to read the setup before the camera starts judging. */ intro: number; /** Spoken first. Defaults to the full instructions. */ say?: string }

/**
 * Plays one set on camera: counts, corrects out loud, then calls onEnd. Whatever is passed as `overlay` covers the picture
 * between sets. The camera stays on throughout. Change `turn` to start the next set.
 */
export function CoachStage({ set, turn, step, overlay, voice, hurt, onEnd, onExit }: { set: StageSet; turn: number; step: string; overlay?: ReactNode; voice: { current: Voice }; hurt: (back: () => void) => ReactNode; onEnd: (s: SetSummary, trace: Trace) => void; onExit: () => void }) {
  const { id, side, target, loaded, gentle, intro, say } = set, spec = COACHED[id]!, x = INFO[id], review = !!overlay
  const canvas = useRef<HTMLCanvasElement>(null), stopEarly = useRef<() => void>(() => {}), ended = useRef(onEnd)
  ended.current = onEnd
  const { mode, switchMode, video, source, user, setUser, ready, error, retry, fail } = useCamera()
  const [attempt, setAttempt] = useState(0)
  const [paused, setPaused] = useState<false | 'pause' | 'hurt'>(false)
  const [sound, setSound] = useState(voice.current.on)
  const [status, setStatus] = useState<Status | null>(null)
  const [tally, setTally] = useState<{ done: number; missed: number; target: number } | null>(null)
  const like = spec.like(side), text = useMemo(() => makeCoach(id, side, undefined, false, gentle).check, [id, side, gentle])

  useEffect(() => { const v = voice.current; return () => v.stop() }, [voice])

  useEffect(() => {
    if (!ready || paused || review) return
    const coach = makeCoach(id, side, target, loaded, gentle), run = new CheckRunner(coach.check, intro), smooth = new FrameSmoother(), v = voice.current, trace = tracer()
    const cv = canvas.current!, ctx = cv.getContext('2d')!
    let raf = 0, prev: Status | null = null, seenTime = -1, go = 0, doneAt = 0, wide: boolean | null = null, failed = 0, corrected = -Infinity
    const t0 = performance.now()
    setTally(null)
    v.say(say ?? coach.check.say)
    const end = () => {
      cancelAnimationFrame(raf)
      setStatus(null)
      ended.current(coach.summary(), trace.done(SIM ? 'simulated' : (source.current?.mode ?? mode) === 'GPU' ? 'A' : 'B', `${cv.width}x${cv.height}`))
    }
    stopEarly.current = end

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const t = performance.now(), el = video.current!
      if (doneAt) { if (t - doneAt > 1800) end(); return }
      let raw: Frame | null
      if (SIM) raw = { ...simulateExercise(id, side, go ? (t - go) / 1000 : -1 - (t - t0) / 1e6, SIM, 1280, 720, 2, gentle), t }
      else {
        if (el.currentTime === seenTime) return // no new picture yet
        seenTime = el.currentTime
        // Turning the phone changes every position, so start again from the new picture.
        const lies = el.videoWidth > el.videoHeight
        if (wide !== null && lies !== wide) { cancelAnimationFrame(raf); setStatus(null); setAttempt(n => n + 1); return }
        wide = lies
        try { raw = source.current?.detect(el, t) ?? null; failed = 0 } catch (e) { if (++failed > 20) { cancelAnimationFrame(raf); fail(e) } return }
      }
      const f = raw && smooth.next(run.prepare(raw)), s = run.update(t, f)
      if (s.phase === 'record' && !go) go = t + 600
      trace.add(t, s.phase === 'record', !!f, s.phase === 'record' || s.phase === 'done' ? s.say ?? (s.ok ? undefined : s.message) : s.phase === 'setup' && !s.ok ? s.message : undefined)
      const w = SIM ? 1280 : el.videoWidth, h = SIM ? 720 : el.videoHeight
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
      ctx.clearRect(0, 0, w, h)
      if (!SIM) drawTracked(ctx, source.current, w, h, user)
      if (f) drawBody(ctx, f, like, { ...LIVE_STYLE, ...(s.bad ? { bone: '#ff7a3d', dot: '#ff7a3d' } : {}), mirror: user && !SIM })

      if (s.phase === 'setup' && !s.ok) v.say(s.message, 5000)
      if (s.phase === 'countdown' && prev?.phase !== 'countdown') v.say('Hold still')
      if (s.phase === 'record' && prev?.phase !== 'record') v.say('Go')
      else if (s.phase === 'record' && !s.ok) v.say(s.message, 5000)
      else if (s.say) {
        // A count must not cut off a correction that is still being spoken.
        const count = /^\d+(\. Good)?$/.test(s.say)
        if (!count) corrected = t
        if (!count || t - corrected > 2200) v.say(s.say)
      }
      if (s.phase === 'done') doneAt = t
      const { done, missed, target: goal } = coach.summary()
      setTally(o => (o?.done === done && o.missed === missed && o.target === goal ? o : { done, missed, target: goal }))
      if (!prev || s.phase !== prev.phase || s.message !== prev.message || s.count !== prev.count || s.bad !== prev.bad || Math.abs(s.fraction - prev.fraction) > 0.01) setStatus(s)
      prev = s
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [ready, paused, review, id, side, target, loaded, gentle, intro, say, turn, attempt, user, like, video, source, fail, voice, mode])

  const pause = (why: 'pause' | 'hurt') => { voice.current.stop(); setPaused(why) }
  const again = () => { setStatus(null); setTally(null); setAttempt(n => n + 1); setPaused(false) }
  const moving = status?.phase === 'record' || status?.phase === 'done', u = spec.mode === 'hold' ? ' s' : ''
  // The picture already shows the count, and the panel the instruction, so only news is written across the picture.
  const news = status && status.message !== text.setup && !/^(\d+ of \d+|Hold, .*)$/.test(status.message) ? status.message : ''
  return <div className={`live ${review ? 'reviewing' : ''}`}>
    <div className={`stage ${status && (!status.ok || status.bad) ? 'warn' : ''}`}>
      <video ref={video} playsInline muted className={user ? 'mirror' : ''} hidden={!!SIM} />
      <canvas ref={canvas} />
      {SIM && !review && <p className="simtag">Simulated body, no camera</p>}
      {status?.phase === 'countdown' && <p className="count" key={status.count}>{status.count}</p>}
      {moving && tally && !review && (!tally.done && tally.missed ? <p className="score trying"><b key={tally.missed}>{tally.missed}{u}</b><span>tried, none counted yet</span></p>
        : <p className="score"><b key={tally.done}>{tally.done}{u}</b><span>of {tally.target}{u}</span>{tally.missed > 0 && <em key={tally.missed}>{tally.missed}{u} not counted</em>}</p>)}
      {!ready && !error && <p className="cue">Starting the camera and body tracker…</p>}
      {error && <div className="overlay" role="alert"><h2>Camera not ready</h2><p>{error}</p><button className="primary" onClick={retry}>Try again</button><button onClick={onExit}>Exit</button></div>}
      {overlay && <div className="overlay review" key={turn}>{overlay}</div>}
      {paused && <div className="overlay" role="alertdialog" aria-label={paused === 'hurt' ? 'Stopped' : 'Paused'}>
        {paused === 'hurt' ? hurt(() => setPaused(false))
          : <PauseMenu again={tally && tally.done + tally.missed ? 'Start this set again' : 'Carry on'} onAgain={again} sound={sound} onSound={() => { const on = !sound; setSound(on); voice.current.on = on }}
              onFlip={SIM ? undefined : () => { setUser(!user); again() }} onExit={onExit} tracker={!SIM && <Tracker source={source} ready={ready} mode={mode} onSwitch={() => { switchMode(); again() }} />}>
              {!!tally && tally.done + tally.missed > 0 && <button onClick={() => { setPaused(false); stopEarly.current() }}>End set and see how it went</button>}</PauseMenu>}
      </div>}
      {ready && !paused && !review && news && <p className="cue" aria-live="polite">{news}</p>}
      {ready && !review && <div className="bar"><i style={{ transform: `scaleX(${status?.fraction ?? 0})` }} /></div>}
    </div>
    <aside className="panel" hidden={review}>
      <Figure id={like} exercise={id} side={side} calm={!SIM && (status?.phase === 'countdown' || status?.phase === 'record')} label={`Demonstration: ${text.todo}`} />
      <div><h1>{x.name}<small>{step}</small></h1><p className="now">{moving || status?.phase === 'countdown' ? text.todo : text.setup}</p></div>
      <div className="controls"><button className="hurt" onClick={() => pause('hurt')} disabled={!!paused}>This hurts, stop</button><button onClick={() => pause('pause')} disabled={!!paused}>Pause</button></div>
    </aside>
  </div>
}

/** Repetitions, or seconds, to try a correction right away. */
const FEW = { reps: 3, hold: 10 }
/** One exercise from the plan. Does the left side, then the right, then reviews. */
export function Coach({ id, unsteady, next, gentler, onExit, onSet, onHurt }: { id: CoachId; unsteady: boolean; /** Where to go after this exercise. */ next?: { label: string; go: () => void }; /** A gentler exercise, offered when a second try doesn’t work either. */ gentler?: { label: string; go: () => void }; onExit: () => void; /** After every full set. */ onSet?: (side: Side, sum: SetSummary, easy: boolean) => void; onHurt?: () => void }) {
  const spec = COACHED[id]!, total = spec.sides ? 2 : 1, few = FEW[spec.mode], voice = useRef(new Voice())
  const [turn, setTurn] = useState(0) // counts up through left, right, left, right
  const [sets, setSets] = useState<(DoneSet & { trace: Trace })[]>([])
  const [review, setReview] = useState(false)
  const [easy, setEasy] = useState(false)
  const [fix, setFix] = useState('') // the cue being practised in a short set
  const side: Side = spec.sides && turn % 2 ? 'R' : 'L', sideName = spec.sides ? (side === 'L' ? 'left' : 'right') : '', mine = sets.slice(-total), tips = tipsOf(mine)
  const end = (sum: SetSummary, trace: Trace) => {
    const all = [...sets, { side: sideName, sum, trace }]
    setSets(all)
    if (!fix) onSet?.(side, sum, easy) // a few repetitions of practice are not a set
    if ((turn + 1) % total !== 0) { setTurn(turn + 1); return }
    const now = all.slice(-total), tip = tipsOf(now)[0]?.tip
    voice.current.say(now.every(s => !s.sum.done && !s.sum.missed) ? 'I couldn’t see enough that time.' : `Set finished. ${wentWell(now, all.slice(-2 * total, -total)) ?? ''} ${tip ? `Next, fix this. ${tip}` : 'Good form.'}`)
    setReview(true)
  }
  const none = !mine.some(s => s.sum.done) && mine.some(s => s.sum.missed), stuck = none && (!!fix || easy)
  const shift = (to: boolean) => { setEasy(to); go('') }
  const go = (cue: string) => { setFix(cue); setTurn(turn + 1); setReview(false) }
  if (unsteady) return <main className="narrow"><h1>Do this one with someone nearby</h1><p>You said you’ve fallen or often feel unsteady, so the app won’t coach you through standing on one leg.</p><button className="primary" onClick={onExit}>Back</button></main>
  return <CoachStage set={{ id, side, gentle: easy, target: fix ? few : undefined, intro: turn === 0 ? 9000 : fix ? 5000 : 7000, say: fix ? `${spec.sides ? `Your ${sideName} side. ` : ''}${few}${spec.mode === 'hold' ? ' seconds' : ''} more. Remember: ${fix}.` : undefined }} turn={turn} voice={voice} onEnd={end} onExit={onExit}
    step={[sideName && `${sideName === 'left' ? 'Left' : 'Right'} side`, easy && 'Easier version', fix ? `Practise: ${fix}` : `Set ${Math.floor(turn / total) + 1}`].filter(Boolean).join(', ')}
    hurt={back => <><h2>Stop there and rest</h2><p>Leave this exercise out for now. If the pain is sharp, or doesn’t settle, see a physiotherapist or doctor before you try it again.</p>
      <button className="primary" onClick={() => { onHurt?.(); onExit() }}>End this exercise</button><button onClick={back}>Pressed by mistake</button></>}
    overlay={review && <><SetReview sets={sets} now={total} stuck={stuck} />
      <div className="nexts">{stuck && gentler && <button className="go" onClick={gentler.go}>{gentler.label}</button>}{none && !easy && <button className={stuck && gentler ? '' : 'go'} onClick={() => shift(true)}>Do the easier version</button>}{easy && !none && mine.every(s => !s.sum.missed && s.sum.done) && <button className="go" onClick={() => shift(false)}>Try the full version</button>}{tips[0] ? <button className={none ? '' : 'go'} onClick={() => go(tips[0].cue)}>Try {few}{spec.mode === 'hold' ? ' seconds' : ''} more with this fix</button> : <button className={easy && !none ? '' : 'go'} onClick={() => go('')}>{mine.some(s => s.sum.done) ? 'Do another set' : 'Try again'}</button>}
        {next && <button onClick={next.go}>{next.label}</button>}<button onClick={onExit}>Finish</button></div>
      <p className="quiet"><b>Not checked:</b> {spec.blind}</p><WrongReport name={INFO[id].name} sets={mine} /></>} />
}
