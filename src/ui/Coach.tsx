import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { INFO, type CoachId } from '../workout/moves'
import { CheckRunner, type Status } from '../analysis/runner'
import { COACHED, makeCoach, type SetSummary } from '../coach/coach'
import { tracer, type Trace } from '../coach/feedback'
import { simulateExercise } from '../coach/sim'
import { drawBody, LIVE_STYLE } from '../pose/draw'
import { FrameSmoother } from '../pose/oneEuro'
import type { Frame, Side } from '../pose/types'
import { SetReview, type DoneSet } from './SetReview'
import { drawTracked, SIM, useCamera } from './camera'
import { Figure } from './Figure'
import { Tracker } from './Tracker'
import { Voice } from './voice'
import { WrongReport } from './WrongReport'

export interface StageSet { id: CoachId; side: Side; target?: number; /** Milliseconds to read the setup before the camera starts judging. */ intro: number; /** Spoken first. Defaults to the full instructions. */ say?: string }

/**
 * Plays one set on camera: counts, corrects out loud, then calls onEnd. Whatever is passed as `overlay` covers the picture
 * between sets. The camera stays on throughout. Change `turn` to start the next set.
 */
export function CoachStage({ set, turn, step, overlay, voice, hurt, onEnd, onExit }: { set: StageSet; turn: number; step: string; overlay?: ReactNode; voice: { current: Voice }; hurt: (back: () => void) => ReactNode; onEnd: (s: SetSummary, trace: Trace) => void; onExit: () => void }) {
  const { id, side, target, intro, say } = set, spec = COACHED[id]!, x = INFO[id], review = !!overlay
  const canvas = useRef<HTMLCanvasElement>(null), stopEarly = useRef<() => void>(() => {}), ended = useRef(onEnd)
  ended.current = onEnd
  const { mode, switchMode, video, source, user, setUser, ready, error, retry, fail } = useCamera()
  const [attempt, setAttempt] = useState(0)
  const [paused, setPaused] = useState<false | 'pause' | 'hurt'>(false)
  const [sound, setSound] = useState(voice.current.on)
  const [status, setStatus] = useState<Status | null>(null)
  const like = spec.like(side), text = useMemo(() => makeCoach(id, side).check, [id, side])

  useEffect(() => { const v = voice.current; return () => v.stop() }, [voice])

  useEffect(() => {
    if (!ready || paused || review) return
    const coach = makeCoach(id, side, target), run = new CheckRunner(coach.check, intro), smooth = new FrameSmoother(), v = voice.current, trace = tracer()
    const cv = canvas.current!, ctx = cv.getContext('2d')!
    let raf = 0, prev: Status | null = null, seenTime = -1, go = 0, doneAt = 0, wide: boolean | null = null, failed = 0, corrected = -Infinity
    const t0 = performance.now()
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
      if (SIM) raw = { ...simulateExercise(id, side, go ? (t - go) / 1000 : -1 - (t - t0) / 1e6, SIM, 1280, 720, 2), t }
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
      if (!prev || s.phase !== prev.phase || s.message !== prev.message || s.count !== prev.count || s.bad !== prev.bad || Math.abs(s.fraction - prev.fraction) > 0.01) setStatus(s)
      prev = s
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [ready, paused, review, id, side, target, intro, say, turn, attempt, user, like, video, source, fail, voice, mode])

  const pause = (why: 'pause' | 'hurt') => { voice.current.stop(); setPaused(why) }
  return <div className={`live ${review ? 'reviewing' : ''}`}>
    <div className={`stage ${status && (!status.ok || status.bad) ? 'warn' : ''}`}>
      <video ref={video} playsInline muted className={user ? 'mirror' : ''} hidden={!!SIM} />
      <canvas ref={canvas} />
      {SIM && <p className="simtag">Simulated body, no camera</p>}
      {status?.phase === 'countdown' && <p className="count" key={status.count}>{status.count}</p>}
      {!ready && !error && <p className="cue">Starting the camera and body tracker…</p>}
      {error && <div className="overlay" role="alert"><h2>Camera not ready</h2><p>{error}</p><button className="primary" onClick={retry}>Try again</button></div>}
      {overlay && <div className="overlay review">{overlay}</div>}
      {paused && <div className="overlay" role="alertdialog" aria-label={paused === 'hurt' ? 'Stopped' : 'Paused'}>
        {paused === 'hurt' ? hurt(() => setPaused(false))
          : <><h2>Paused</h2><button className="primary" onClick={() => setPaused(false)}>Restart this set</button></>}
      </div>}
      {ready && !paused && !review && status && <p className="cue" aria-live="polite">{status.message}</p>}
      {ready && !review && <div className="bar"><i style={{ transform: `scaleX(${status?.fraction ?? 0})` }} /></div>}
    </div>
    <aside className="panel" hidden={review}>
      <p className="step">{step}</p>
      <h1>{x.name}</h1>
      <Figure detail id={like} exercise={id} side={side} calm={!SIM && (status?.phase === 'countdown' || status?.phase === 'record')} label={`Demonstration: ${text.todo}`} />
      <p><b>Get ready.</b> {text.setup}</p>
      <p><b>Then.</b> {text.todo}</p>
      <div className="controls">
        <button className="hurt" onClick={() => pause('hurt')} disabled={!!paused || review}>This hurts, stop</button>
        <button onClick={() => pause('pause')} disabled={!!paused || !ready || review}>Pause</button>
        <button onClick={() => { setStatus(null); setAttempt(n => n + 1) }} disabled={!!paused || !ready || review}>Restart</button>
        <button onClick={() => stopEarly.current()} disabled={!!paused || review || status?.phase !== 'record'}>End set</button>
        <button onClick={() => { const on = !sound; setSound(on); voice.current.on = on; if (!on) voice.current.stop() }} aria-pressed={sound}>Voice {sound ? 'on' : 'off'}</button>
        {!SIM && <button onClick={() => { setStatus(null); setUser(!user) }} disabled={review}>Flip camera</button>}
        <button onClick={onExit}>Exit</button>
      </div>
      {!SIM && <Tracker source={source} ready={ready} mode={mode} onSwitch={() => { setStatus(null); switchMode() }} />}
    </aside>
  </div>
}

/** One exercise from the plan. Does the left side, then the right, then reviews. */
export function Coach({ id, unsteady, onExit, onSet, onHurt }: { id: CoachId; unsteady: boolean; onExit: () => void; /** After every set. */ onSet?: (side: Side, sum: SetSummary) => void; onHurt?: () => void }) {
  const spec = COACHED[id]!, total = spec.sides ? 2 : 1, voice = useRef(new Voice())
  const [turn, setTurn] = useState(0) // counts up through left, right, left, right
  const [sets, setSets] = useState<(DoneSet & { trace: Trace })[]>([])
  const [review, setReview] = useState(false)
  const side: Side = spec.sides && turn % 2 ? 'R' : 'L', sideName = spec.sides ? (side === 'L' ? 'left' : 'right') : ''
  const end = (sum: SetSummary, trace: Trace) => {
    setSets(old => [...old, { side: sideName, sum, trace }]); onSet?.(side, sum)
    if ((turn + 1) % total !== 0) { setTurn(turn + 1); return }
    voice.current.say(!sum.done && !sum.missed ? 'I couldn’t see enough that time.' : sum.tips[0] ? `Set finished. ${sum.tips[0].tip}` : 'Set finished. Good form.')
    setReview(true)
  }
  if (unsteady) return <main className="narrow"><h1>Do this one with someone nearby</h1><p>You said you’ve fallen or often feel unsteady, so the app won’t coach you through standing on one leg.</p><button className="primary" onClick={onExit}>Back</button></main>
  return <CoachStage set={{ id, side, intro: turn === 0 ? 9000 : 7000 }} turn={turn} voice={voice} onEnd={end} onExit={onExit}
    step={`${spec.sides ? `${sideName === 'left' ? 'Left' : 'Right'} side, set ` : 'Set '}${Math.floor(turn / total) + 1}`}
    hurt={back => <><h2>Stop there and rest</h2><p>Leave this exercise out for now. If the pain is sharp, or doesn’t settle, see a physiotherapist or doctor before you try it again.</p>
      <button className="primary" onClick={() => { onHurt?.(); onExit() }}>End this exercise</button><button onClick={back}>Pressed by mistake</button></>}
    overlay={review && <><SetReview name={INFO[id].name} sets={sets} blind={spec.blind} />
      <WrongReport name={INFO[id].name} sets={sets.slice(-total)} />
      <div className="row"><button className="primary" onClick={() => { setTurn(turn + 1); setReview(false) }}>Do another set</button><button onClick={onExit}>Finish</button></div></>} />
}
