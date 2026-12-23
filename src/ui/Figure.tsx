import { useEffect, useRef } from 'react'
import type { PoseId as CheckId } from '../analysis/checks'
import { drawBody } from '../pose/draw'
import { HEALTHY, simulate } from '../sim/body'
import type { CoachId as ExerciseId } from '../workout/moves'
import { simulateExercise } from '../coach/sim'
import type { Side } from '../pose/types'

const LOOP: Partial<Record<CheckId, number>> = { pushup: 3.4, press: 3.4, curl: 3.4, rdl: 3.4, plank: 5, squatFront: 3.4, squatSide: 3.4, lungeL: 3.4, lungeR: 3.4, slSquatL: 8.2, slSquatR: 8.2, armsOut: 5, walk: 9, overhead: 4.5, ankleL: 4.5, ankleR: 4.5, balanceL: 5, balanceR: 5 }

/** A moving stick figure that shows what to do. */
export function Figure({ id, label, exercise, side = 'L' }: { id: CheckId; label: string; exercise?: ExerciseId; side?: Side }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const loop = exercise && /^(ankle|armsOut|fold)/.test(id) ? 6 : LOOP[id] ?? (id.startsWith('posture') ? undefined : /^(ham|hipExt|fold)/.test(id) ? 5 : 12)
    let raf = 0
    const paint = (ms: number) => {
      const sec = !loop ? -1 : still ? (/^(squat|pushup|press|curl|rdl)/.test(id) || id.startsWith('lunge') ? 1.7 : 3.2) : (ms / 1000) % loop
      ctx.clearRect(0, 0, 480, 480)
      const f = exercise ? simulateExercise(exercise, side, sec, HEALTHY, 480, 480) : simulate(id, sec, undefined, 480, 480)
      // The walker crosses a whole room, so the view follows it.
      const dx = id === 'walk' ? 240 - (f.pts[23].x + f.pts[24].x) / 2 : 0
      drawBody(ctx, { ...f, pts: f.pts.map(p => ({ ...p, x: p.x + dx })) }, id, { bone: '#12333a', dot: '#12333a', accent: '#e4541a' })
      if (loop && !still) raf = requestAnimationFrame(paint)
    }
    paint(performance.now())
    return () => cancelAnimationFrame(raf)
  }, [id, exercise, side])
  return <canvas ref={ref} width={480} height={480} className="figure" role="img" aria-label={label} />
}
