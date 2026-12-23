import type { Frame } from './types'

const alpha = (cutoff: number, dt: number) => { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1) }

class OneEuro {
  private x: number | null = null
  private dx = 0
  constructor(private minCutoff: number, private beta: number) {}
  next(v: number, dt: number) {
    if (this.x === null) { this.x = v; return v }
    const d = (v - this.x) / dt
    this.dx += alpha(1, dt) * (d - this.dx)
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (v - this.x)
    return this.x
  }
}

/** Removes jitter when still and stays responsive when moving. Works in body-size-independent units. */
export class FrameSmoother {
  private f: [OneEuro, OneEuro][] = []
  private last: number | null = null
  next(frame: Frame): Frame {
    // A gap means the person left and came back: start again instead of dragging old positions along.
    if (this.last === null || frame.t - this.last > 500) this.f = frame.pts.map(() => [new OneEuro(1.7, 6), new OneEuro(1.7, 6)])
    const dt = Math.max(0.005, (frame.t - (this.last ?? frame.t - 33)) / 1000)
    this.last = frame.t
    const s = frame.h
    return { ...frame, pts: frame.pts.map((p, i) => ({ x: this.f[i][0].next(p.x / s, dt) * s, y: this.f[i][1].next(p.y / s, dt) * s, v: p.v })) }
  }
}
