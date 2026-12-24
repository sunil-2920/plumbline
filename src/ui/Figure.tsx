import { useEffect, useRef, useState } from 'react'
import type { PoseId as CheckId } from '../analysis/checks'
import { fit, ready, render } from '../figure/render'
import { MISTAKE, sceneFor } from '../figure/scene'
import { drawBody } from '../pose/draw'
import type { Side } from '../pose/types'
import { HEALTHY, simulate } from '../sim/body'
import { simulateExercise } from '../coach/sim'
import type { CoachId as ExerciseId } from '../workout/moves'

const PITCH = 0.16

/** A 3D person who shows what to do. Drag to look from another side. With `detail`, it names the muscles and can show the usual mistake. */
export function Figure({ id, label, exercise, side = 'L', detail = false, calm = false, still: photo = false, wrong: forced = false }: { /** One picture that does not move, for lists. */ still?: boolean; /** Shows the usual mistake, when something else decides. */ wrong?: boolean; /** Holds still on phones, which need their graphics chip for the body tracker. */ calm?: boolean; id: CheckId; label: string; exercise?: ExerciseId; side?: Side; detail?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), turned = useRef(0), grabbed = useRef<number | null>(null)
  const resting = useRef(false)
  resting.current = calm && matchMedia('(pointer: coarse)').matches
  const [wrong, setWrong] = useState(false), mistake = exercise && MISTAKE[exercise]
  useEffect(() => { setWrong(false); turned.current = 0 }, [id, exercise, side])
  const bad = (wrong || forced) && !!mistake, names = sceneFor(id, exercise, side).names
  useEffect(() => {
    const el = ref.current!, ctx = el.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const scene = sceneFor(id, exercise, side, bad), yaw = scene.yaw * Math.PI / 180, view = ready() ? fit(sceneFor(id, exercise, side), yaw, PITCH) : null
    let raf = 0, seen = true, last = -1
    if (photo && view) {
      const shoot = () => { const S = Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1)); if (S) { el.width = el.height = S; render(ctx, scene, scene.still, view, yaw, PITCH, bad) } }
      const size = new ResizeObserver(shoot); size.observe(el)
      return () => size.disconnect()
    }
    const paint = (ms: number) => {
      raf = requestAnimationFrame(paint)
      // Nothing is drawn while out of sight, and 30 pictures a second leaves room for the body tracker.
      if (!seen || (resting.current && last > 0) || !el.clientWidth || ms - last < 30) return
      last = ms
      const S = Math.min(900, Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1)))
      if (el.width !== S) el.width = el.height = S
      const sec = !scene.loop ? 0 : still ? scene.still : (ms / 1000) % scene.loop
      if (view) return render(ctx, scene, sec, view, yaw + turned.current + (still || turned.current ? 0 : Math.sin(ms / 2600) * 0.22), PITCH, bad)
      const f = exercise ? simulateExercise(exercise, side, sec || -1, HEALTHY, S, S) : simulate(id, sec || -1, undefined, S, S), dx = id === 'walk' ? S / 2 - (f.pts[23].x + f.pts[24].x) / 2 : 0
      ctx.clearRect(0, 0, S, S); drawBody(ctx, { ...f, pts: f.pts.map(p => ({ ...p, x: p.x + dx })) }, id, { bone: '#12333a', dot: '#12333a', accent: '#e4541a' })
    }
    const watch = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting }); watch.observe(el)
    raf = requestAnimationFrame(paint)
    return () => { cancelAnimationFrame(raf); watch.disconnect() }
  }, [id, exercise, side, bad, photo])
  const canvas = <canvas ref={ref} width={480} height={480} className="figure" role="img" aria-label={bad ? `Common mistake: ${mistake!.text}` : label}
    onPointerDown={e => { grabbed.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
    onPointerMove={e => { if (grabbed.current === null) return; turned.current += (grabbed.current - e.clientX) * 0.011 || 0; grabbed.current = e.clientX }}
    onPointerUp={() => { grabbed.current = null }} onPointerCancel={() => { grabbed.current = null }} />
  if (!detail) return canvas
  return <div className="demo">{canvas}
    {mistake && <div className="seg" role="group" aria-label="What to show"><button aria-pressed={!bad} onClick={() => setWrong(false)}>Good form</button><button aria-pressed={bad} onClick={() => setWrong(true)}>Common mistake</button></div>}
    <p className="quiet">{bad ? mistake!.text : names && <><span className="hot" aria-hidden="true" /> {/Stretch|kneeToWall/.test(exercise ?? '') ? 'Stretching' : 'Working'}: {names}. </>}{!bad && 'Drag to turn.'}</p></div>
}
