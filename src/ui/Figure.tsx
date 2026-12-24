import { useEffect, useRef, useState } from 'react'
import type { PoseId as CheckId } from '../analysis/checks'
import { isDemo } from '../figure/demos'
import { usePerson, type Person } from '../figure/person'
import { fit, loadPerson, ready, render } from '../figure/render'
import { MISTAKE, sceneFor, type Scene } from '../figure/scene'
import { drawBody } from '../pose/draw'
import type { Frame, Side } from '../pose/types'
import { COACHED } from '../coach/coach'
import type { V } from '../figure/shape'
import { HEALTHY, simulate } from '../sim/body'
import { simulateExercise } from '../coach/sim'
import type { CoachId as ExerciseId } from '../workout/moves'

const PITCH = 0.16
/** People already loaded, and pictures already drawn: coming back to a screen shows them at once. */
const here = new Set<Person>(), drawn = new Map<string, HTMLCanvasElement>()
const keep = (key: string, el: HTMLCanvasElement) => { const c = document.createElement('canvas'); c.width = el.width; c.height = el.height; c.getContext('2d')!.drawImage(el, 0, 0); drawn.set(key, c); if (drawn.size > 90) drawn.delete(drawn.keys().next().value!) }
/** What the 3D person is based on when the camera coach does not know the exercise. */
export const likeOf = (id: ExerciseId): CheckId => COACHED[id]?.like('L') ?? 'postureFront'
/** A plain side view of 3D points, for browsers without 3D drawing. */
const flatten = (w: V[], yaw: number, S: number): Frame => ({ t: 0, w: S, h: S, pts: w.slice(0, 33).map(p => ({ x: S / 2 + (p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw)) * S * 0.45, y: S * 0.95 - p[1] * S * 0.45, v: 1 })) })

/** A 3D person who shows what to do. Drag to look from another side. With `detail`, it names the muscles and can show the usual mistake. */
export function Figure({ id, label, exercise, side = 'L', detail = false, calm = false, still: photo = false, wrong: forced = false, muscles, spin = false, who: asked, turn = 0 }: { /** Seen from another side, in radians. */ turn?: number; /** Someone other than the chosen person. */ who?: Person; /** Lights up these muscles in place of the movement's own. */ muscles?: Scene['muscles']; /** Turns all the way round, to show the back too. */ spin?: boolean; /** One picture that does not move, for lists. */ still?: boolean; /** Shows the usual mistake, when something else decides. */ wrong?: boolean; /** Holds still on phones, which need their graphics chip for the body tracker. */ calm?: boolean; id: CheckId; label: string; exercise?: ExerciseId; side?: Side; detail?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), turned = useRef(0), grabbed = useRef<number | null>(null)
  const resting = useRef(false), chosen = usePerson(), who = asked ?? chosen
  resting.current = calm && matchMedia('(pointer: coarse)').matches
  const [wrong, setWrong] = useState(false), mistake = exercise && MISTAKE[exercise]
  const lit = useRef(muscles); lit.current = muscles
  useEffect(() => { setWrong(false); turned.current = 0 }, [id, exercise, side])
  const bad = (wrong || forced) && !!mistake, { names, stretch } = sceneFor(id, exercise, side)
  useEffect(() => {
    const el = ref.current!, ctx = el.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const base = sceneFor(id, exercise, side, bad), scene = lit.current ? { ...base, muscles: lit.current } : base, yaw = scene.yaw * Math.PI / 180 + turn, pitch = scene.pitch ?? PITCH, whole = sceneFor(id, exercise, side), view = ready() ? fit(photo ? /* A picture is framed around the one moment it shows. */ { ...whole, loop: 0, world: () => whole.world(whole.still) } : whole, yaw, pitch) : null
    let raf = 0, seen = true, last = -1, off = false, shown: Person | undefined = here.has(who) ? who : undefined, waiting = !here.has(who)
    if (!waiting) { el.dataset.here = ''; el.dataset.now = '' }
    // Nothing is drawn until the person has arrived. If they cannot, the plain figure takes over.
    const arrived = loadPerson(who).then(ok => { if (ok) here.add(who); if (off) return false; shown = ok ? who : undefined; if (waiting) last = -1; waiting = false; el.dataset.here = ''; return true })
    if (photo && view) {
      const shoot = () => { const S = Math.round(el.clientWidth * Math.min(3, devicePixelRatio || 1)); if (!S) return; el.width = el.height = S
        const key = [who, id, exercise, side, bad, turn, S, JSON.stringify(lit.current ?? '')].join(), old = drawn.get(key)
        if (old) { ctx.drawImage(old, 0, 0); return }
        render(ctx, scene, scene.still, view, yaw, pitch, bad, shown); if (shown) keep(key, el) }
      if (!waiting) shoot()
      const size = new ResizeObserver(shoot); void arrived.then(ok => { if (ok) size.observe(el) })
      return () => { off = true; size.disconnect() }
    }
    const paint = (ms: number) => {
      raf = requestAnimationFrame(paint)
      // Nothing is drawn while out of sight, and 30 pictures a second leaves room for the body tracker.
      if (waiting || !seen || (resting.current && last > 0) || !el.clientWidth || ms - last < 30) return
      last = ms
      const S = Math.min(900, Math.round(el.clientWidth * Math.min(3, devicePixelRatio || 1)))
      if (el.width !== S) el.width = el.height = S
      const sec = !scene.loop ? 0 : still ? scene.still : (ms / 1000) % scene.loop
      if (view) return render(ctx, lit.current ? { ...scene, muscles: lit.current } : scene, sec, view, yaw + turned.current + (still ? 0 : spin ? ms / 2600 : turned.current ? 0 : Math.sin(ms / 2600) * 0.22), pitch, bad, shown)
      const f = isDemo(exercise) ? flatten(scene.world(sec), yaw, S) : exercise ? simulateExercise(exercise, side, sec || -1, HEALTHY, S, S) : simulate(id, sec || -1, undefined, S, S), dx = id === 'walk' ? S / 2 - (f.pts[23].x + f.pts[24].x) / 2 : 0
      ctx.clearRect(0, 0, S, S); drawBody(ctx, { ...f, pts: f.pts.map(p => ({ ...p, x: p.x + dx })) }, id, { bone: '#f2f7f6', dot: '#f2f7f6', accent: '#e4541a' })
    }
    const watch = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting }); watch.observe(el)
    if (waiting) raf = requestAnimationFrame(paint); else paint(performance.now())
    return () => { off = true; cancelAnimationFrame(raf); watch.disconnect() }
  }, [id, exercise, side, bad, photo, spin, who, turn])
  const canvas = <canvas ref={ref} width={480} height={480} className="figure" role="img" aria-label={bad ? `Common mistake: ${mistake!.text}` : label}
    onPointerDown={e => { grabbed.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
    onPointerMove={e => { if (grabbed.current === null) return; turned.current += (grabbed.current - e.clientX) * 0.011 || 0; grabbed.current = e.clientX }}
    onPointerUp={() => { grabbed.current = null }} onPointerCancel={() => { grabbed.current = null }} />
  if (!detail) return canvas
  return <div className="demo">{canvas}
    {mistake && <div className="seg" role="group" aria-label="What to show"><button aria-pressed={!bad} onClick={() => setWrong(false)}>Good form</button><button aria-pressed={bad} onClick={() => setWrong(true)}>Common mistake</button></div>}
    <p className="quiet">{bad ? mistake!.text : names && <><span className="hot" aria-hidden="true" /> {stretch || /Stretch|kneeToWall/.test(exercise ?? '') ? 'Stretching' : 'Working'}: {names}. </>}{!bad && 'Drag to turn.'}</p></div>
}
