import { useCallback, useEffect, useRef, useState } from 'react'
import { checkById, type CheckId } from '../analysis/checks'
import { CheckRunner, type CheckResult, type Status } from '../analysis/runner'
import { drawBody, LIVE_STYLE } from '../pose/draw'
import { FrameSmoother } from '../pose/oneEuro'
import type { Frame } from '../pose/types'
import { simulate } from '../sim/body'
import { drawTracked, SIM, useCamera } from './camera'
import { Figure } from './Figure'
import { Tracker } from './Tracker'
import { Voice } from './voice'

/** The instruction without its countdown. */
const cue = (s: Status) => s.message.split(',')[0]

export function Live({ ids, onDone, onExit }: { ids: CheckId[]; onDone: (r: CheckResult[]) => void; onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { mode, switchMode, video, source, user, setUser, ready, error, retry, fail } = useCamera()
  const voice = useRef(new Voice())
  const results = useRef<CheckResult[]>([])
  const [index, setIndex] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [paused, setPaused] = useState<false | 'pause' | 'hurt'>(false)
  const [sound, setSound] = useState(true)
  const [status, setStatus] = useState<Status | null>(null)
  const check = checkById(ids[index])

  useEffect(() => { const v = voice.current; return () => v.stop() }, [])

  const finish = useCallback((r: CheckResult) => {
    results.current = [...results.current, r]
    if (index + 1 < ids.length) { setIndex(index + 1); setStatus(null); setPaused(false) } else onDone(results.current)
  }, [index, ids, onDone])

  useEffect(() => {
    if (!ready || paused) return
    const run = new CheckRunner(check, index === 0 ? 8000 : 7000), smooth = new FrameSmoother(), v = voice.current
    const cv = canvas.current!, ctx = cv.getContext('2d')!
    let raf = 0, snapshot: string | undefined, best: HTMLCanvasElement | null = null
    let prev: Status | null = null, seenTime = -1, go = 0, doneAt = 0, wide: boolean | null = null, failed = 0
    const t0 = performance.now()
    v.say(check.say)

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const t = performance.now(), el = video.current!
      if (doneAt) { if (t - doneAt > 2000) { cancelAnimationFrame(raf); finish({ ...run.result(), snapshot }) } return }
      let raw: Frame | null
      if (SIM) raw = { ...simulate(check.id, go ? (t - go) / 1000 : -1 - (t - t0) / 1e6, SIM, 1280, 720, 2), t }
      else {
        if (el.currentTime === seenTime) return // no new picture yet
        seenTime = el.currentTime
        // Turning the phone changes every position, so start again from the new picture.
        const lies = el.videoWidth > el.videoHeight
        if (wide !== null && lies !== wide) { cancelAnimationFrame(raf); setStatus(null); setAttempt(n => n + 1); return }
        wide = lies
        try { raw = source.current?.detect(el, t) ?? null; failed = 0 } catch (e) {
          if (++failed > 20) { cancelAnimationFrame(raf); fail(e) }
          return
        }
      }
      const f = raw && smooth.next(run.prepare(raw))
      const s = run.update(t, f)
      if (s.phase === 'record' && !go) go = t + 600

      const w = SIM ? 1280 : el.videoWidth, h = SIM ? 720 : el.videoHeight
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
      ctx.clearRect(0, 0, w, h)
      if (!SIM) drawTracked(ctx, source.current, w, h, user)
      if (f) drawBody(ctx, f, check.id, { ...LIVE_STYLE, mirror: user && !SIM })
      if (f && s.peak) {
        best ??= document.createElement('canvas')
        best.width = Math.round(w / h * 540); best.height = 540
        const b = best.getContext('2d')!
        b.fillStyle = '#12333a'; b.fillRect(0, 0, best.width, best.height)
        if (!SIM && !drawTracked(b, source.current, best.width, best.height, false)) b.drawImage(el, 0, 0, best.width, best.height)
        b.scale(540 / h, 540 / h); drawBody(b, f, check.id, LIVE_STYLE)
      }

      if (s.phase === 'setup' && !s.ok) v.say(s.message, 5000)
      if (s.phase === 'countdown' && prev?.phase !== 'countdown') v.say('Hold still')
      if (s.phase === 'record' && prev?.phase !== 'record') v.say(check.id.startsWith('posture') ? 'Keep still' : /^(squat|balance|lunge|slSquat|walk)/.test(check.id) ? 'Go' : `Go. ${cue(s)}`)
      // Two-way checks change direction halfway.
      else if (s.phase === 'record' && prev?.phase === 'record' && s.ok && prev.ok && !/^(squat|balance|posture|lunge|slSquat|walk)/.test(check.id) && cue(s) !== cue(prev)) v.say(cue(s))
      if (s.phase === 'record' && /^(squat|lunge|slSquat)/.test(check.id) && prev?.phase === 'record' && s.fraction > prev.fraction) v.say(s.message.split(' ')[0])
      if (s.phase === 'record' && !s.ok) v.say(s.message, 5000)
      if (s.phase === 'done') { snapshot = best?.toDataURL('image/jpeg', 0.8); doneAt = t; v.say(index + 1 < ids.length ? 'Good. Next one.' : 'All done.') }
      if (!prev || s.phase !== prev.phase || s.message !== prev.message || s.count !== prev.count || Math.abs(s.fraction - prev.fraction) > 0.01) setStatus(s)
      prev = s
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [ready, paused, check, index, attempt, user, finish, ids.length, video, source, fail])

  const pause = (why: 'pause' | 'hurt') => { voice.current.stop(); setPaused(why) }
  const skip = () => { if (index + 1 < ids.length) { setIndex(index + 1); setStatus(null); setPaused(false) } else onDone(results.current) }
  const phase = status?.phase

  return (
    <div className="live">
      <div className={`stage ${status && !status.ok ? 'warn' : ''}`}>
        <video ref={video} playsInline muted className={user ? 'mirror' : ''} hidden={!!SIM} />
        <canvas ref={canvas} />
        {SIM && <p className="simtag">Simulated body, no camera</p>}
        {phase === 'countdown' && <p className="count" key={status!.count}>{status!.count}</p>}
        {!ready && !error && <p className="cue">Starting the camera and body tracker…</p>}
        {error && <div className="overlay" role="alert"><h2>Camera not ready</h2><p>{error}</p><button className="primary" onClick={() => retry()}>Try again</button></div>}
        {paused && <div className="overlay" role="alertdialog" aria-label={paused === 'hurt' ? 'Stopped' : 'Paused'}>
          {paused === 'hurt' ? <><h2>Stop there and rest</h2><p>This check will be marked as painful, and exercises that load the area will be left out. If the pain is sharp or doesn’t settle, end here and see a professional.</p>
            <button className="primary" onClick={() => onDone([...results.current, { id: check.id, measures: {}, quality: 'poor', hurt: true }])}>End and see report</button>
            <button onClick={() => finish({ id: check.id, measures: {}, quality: 'poor', hurt: true })}>It settled, go to the next check</button>
            <button onClick={() => setPaused(false)}>Pressed by mistake</button></>
            : <><h2>Paused</h2><button className="primary" onClick={() => setPaused(false)}>Restart this check</button></>}
        </div>}
        {ready && !paused && status && <p className="cue" aria-live="polite">{status.message}</p>}
        {ready && <div className="bar"><i style={{ transform: `scaleX(${status?.fraction ?? 0})` }} /></div>}
      </div>
      <aside className="panel">
        <p className="step">{index + 1} of {ids.length}</p>
        <h1>{check.name}</h1>
        <Figure id={check.id} calm={!SIM && (status?.phase === 'countdown' || status?.phase === 'record')} label={`Demonstration: ${check.todo}`} />
        <p><b>Get ready.</b> {check.setup}</p>
        <p><b>Then.</b> {check.todo}</p>
        <div className="controls">
          <button className="hurt" onClick={() => pause('hurt')} disabled={!!paused}>This hurts, stop</button>
          <button onClick={() => pause('pause')} disabled={!!paused || !ready}>Pause</button>
          <button onClick={() => { setStatus(null); setAttempt(n => n + 1) }} disabled={!!paused || !ready}>Restart</button>
          <button onClick={skip} disabled={!!error}>Skip</button>
          <button onClick={() => { const on = !sound; setSound(on); voice.current.on = on; if (!on) voice.current.stop() }} aria-pressed={sound}>Voice {sound ? 'on' : 'off'}</button>
          {!SIM && <button onClick={() => { setStatus(null); setUser(!user) }}>Flip camera</button>}
          <button onClick={onExit}>Exit</button>
        </div>
      {!SIM && <Tracker source={source} ready={ready} mode={mode} onSwitch={() => { setStatus(null); switchMode() }} />}
      </aside>
    </div>
  )
}
