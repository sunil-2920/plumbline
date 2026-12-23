import { useEffect, useMemo, useRef, useState } from 'react'
import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { CheckRunner, type Status } from '../analysis/runner'
import { COACHED, makeCoach } from '../coach/coach'
import { simulateExercise } from '../coach/sim'
import { drawBody, LIVE_STYLE } from '../pose/draw'
import { FrameSmoother } from '../pose/oneEuro'
import type { Frame, Side } from '../pose/types'
import { SIM, useCamera } from './camera'
import { Figure } from './Figure'
import { SetReview, type DoneSet } from './SetReview'
import { Voice } from './voice'

/** One exercise on camera: counts, corrects out loud, then reviews. Does the left side, then the right. */
export function Coach({ id, unsteady, onExit }: { id: ExerciseId; unsteady: boolean; onExit: () => void }) {
  const spec = COACHED[id]!, x = EXERCISES[id], total = spec.sides ? 2 : 1
  const canvas = useRef<HTMLCanvasElement>(null), voice = useRef(new Voice()), stopEarly = useRef<() => void>(() => {})
  const { video, source, user, setUser, ready, error, retry, fail } = useCamera()
  const [turn, setTurn] = useState(0) // counts up through left, right, left, right
  const [attempt, setAttempt] = useState(0)
  const [sets, setSets] = useState<DoneSet[]>([])
  const [review, setReview] = useState(false)
  const [paused, setPaused] = useState<false | 'pause' | 'hurt'>(false)
  const [sound, setSound] = useState(true)
  const [status, setStatus] = useState<Status | null>(null)
  const side: Side = spec.sides && turn % 2 ? 'R' : 'L', sideName = spec.sides ? (side === 'L' ? 'left' : 'right') : ''
  const like = spec.like(side), text = useMemo(() => makeCoach(id, side).check, [id, side])

  useEffect(() => { const v = voice.current; return () => v.stop() }, [])

  useEffect(() => {
    if (!ready || paused || review) return
    const coach = makeCoach(id, side), run = new CheckRunner(coach.check, turn === 0 ? 9000 : 7000), smooth = new FrameSmoother(), v = voice.current
    const cv = canvas.current!, ctx = cv.getContext('2d')!
    let raf = 0, prev: Status | null = null, seenTime = -1, go = 0, doneAt = 0, failed = 0, corrected = -Infinity
    const t0 = performance.now()
    v.say(coach.check.say)
    const end = () => {
      cancelAnimationFrame(raf)
      const sum = coach.summary()
      setSets(old => [...old, { side: sideName, sum }]); setStatus(null)
      const again = (turn + 1) % total !== 0
      if (again) setTurn(turn + 1)
      else { v.say(!sum.done ? 'I couldn’t see enough that time.' : sum.tips[0] ? `Set finished. ${sum.tips[0].tip}` : 'Set finished. Good form.'); setReview(true) }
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
        try { raw = source.current?.detect(el, t) ?? null; failed = 0 } catch (e) { if (++failed > 20) { cancelAnimationFrame(raf); fail(e) } return }
      }
      const f = raw && smooth.next(run.prepare(raw)), s = run.update(t, f)
      if (s.phase === 'record' && !go) go = t + 600
      const w = SIM ? 1280 : el.videoWidth, h = SIM ? 720 : el.videoHeight
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
      ctx.clearRect(0, 0, w, h)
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
  }, [ready, paused, review, id, side, sideName, turn, total, attempt, user, like, video, source, fail])

  const pause = (why: 'pause' | 'hurt') => { voice.current.stop(); setPaused(why) }
  if (unsteady) return <main className="narrow"><h1>Do this one with someone nearby</h1><p>You said you’ve fallen or often feel unsteady, so the app won’t coach you through standing on one leg.</p><button className="primary" onClick={onExit}>Back</button></main>

  return <div className={`live ${review ? 'reviewing' : ''}`}>
    <div className={`stage ${status && (!status.ok || status.bad) ? 'warn' : ''}`}>
      <video ref={video} playsInline muted className={user ? 'mirror' : ''} hidden={!!SIM} />
      <canvas ref={canvas} />
      {SIM && <p className="simtag">Simulated body, no camera</p>}
      {status?.phase === 'countdown' && <p className="count" key={status.count}>{status.count}</p>}
      {!ready && !error && <p className="cue">Starting the camera and body tracker…</p>}
      {error && <div className="overlay" role="alert"><h2>Camera not ready</h2><p>{error}</p><button className="primary" onClick={retry}>Try again</button></div>}
      {review && <div className="overlay review"><SetReview name={x.name} sets={sets} blind={spec.blind} />
        <div className="row"><button className="primary" onClick={() => { setTurn(turn + 1); setReview(false) }}>Do another set</button><button onClick={onExit}>Finish</button></div></div>}
      {paused && <div className="overlay" role="alertdialog" aria-label={paused === 'hurt' ? 'Stopped' : 'Paused'}>
        {paused === 'hurt' ? <><h2>Stop there and rest</h2><p>Leave this exercise out for now. If the pain is sharp, or doesn’t settle, see a physiotherapist or doctor before you try it again.</p>
          <button className="primary" onClick={onExit}>End this exercise</button><button onClick={() => setPaused(false)}>Pressed by mistake</button></>
          : <><h2>Paused</h2><button className="primary" onClick={() => setPaused(false)}>Restart this set</button></>}
      </div>}
      {ready && !paused && !review && status && <p className="cue" aria-live="polite">{status.message}</p>}
      {ready && !review && <div className="bar"><i style={{ transform: `scaleX(${status?.fraction ?? 0})` }} /></div>}
    </div>
    <aside className="panel" hidden={review}>
      <p className="step">{spec.sides ? `${sideName === 'left' ? 'Left' : 'Right'} side, set ` : 'Set '}{Math.floor(turn / total) + 1}</p>
      <h1>{x.name}</h1>
      <Figure id={like} exercise={id} side={side} label={`Demonstration: ${text.todo}`} />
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
    </aside>
  </div>
}
