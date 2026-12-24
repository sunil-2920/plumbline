import type { SetSummary } from './coach'

/** How a set was seen and what the app said, kept only until the next set. Holds no pictures and no body positions. */
export interface Trace { /** Spoken or shown, with seconds since "Go" (negative while getting ready). */ said: { at: number; text: string }[]; seconds: number; /** Share of camera pictures in which the body was found. */ seen: number; rate: number; mode: string; picture: string }
export const WRONG = ['It counted a bad one', 'It rejected a good one', 'It missed some, or counted extra', 'It said something wrong', 'It lost sight of me'] as const
export type Wrong = typeof WRONG[number]
export interface ReportedSet { side: string; sum: SetSummary; trace: Trace }

/** Plain text, so people can read all of it before they send it. */
export function feedback({ name, what, note, sets, device, version }: { name: string; what: Wrong; note: string; sets: ReportedSet[]; device: string; version: string }): string {
  const own = note.trim()
  return [`Plumbline: ${what.toLowerCase()}`, `Exercise: ${name}`, ...(own ? [`What happened: ${own}`] : []),
    ...sets.flatMap(({ side, sum, trace }) => {
      const u = sum.mode === 'hold' ? ' s' : ''
      return ['', `Set${side && `, ${side} side`}: ${sum.done}${u} counted, ${sum.missed}${u} not counted, target ${sum.target}${u}, ${trace.seconds} s long`,
        `Corrections: ${sum.tips.map(t => `${t.id} ${t.count}`).join(', ') || 'none'}`,
        `App said: ${trace.said.map(s => `[${s.at} s] ${s.text}`).join(' ') || 'nothing'}`,
        `Tracking: body found in ${trace.seen}% of pictures, ${trace.rate} a second, mode ${trace.mode}, ${trace.picture}`]
    }), '', `Device: ${device}`, `Version: ${version}`].join('\n')
}

/** Collects the trace while a set runs. */
export function tracer() {
  const said: { t: number; text: string }[] = []
  let go = 0, first = 0, last = 0, all = 0, found = 0, shown = ''
  return {
    /** Once per camera picture. `text` is what the app is telling the person, if anything. */
    add(t: number, recording: boolean, body: boolean, text?: string) {
      first ||= t; last = t; all++; if (body) found++
      if (recording && !go) go = t
      if (text && text !== shown) said.push({ t, text })
      shown = text ?? ''
    },
    done: (mode: string, picture: string): Trace => ({
      said: said.slice(-40).map(s => ({ at: Math.round((s.t - (go || last)) / 1000), text: s.text })), seconds: go ? Math.round((last - go) / 1000) : 0,
      seen: all ? Math.round(100 * found / all) : 0, rate: last > first ? Math.round((all - 1) * 1000 / (last - first)) : 0, mode, picture,
    }),
  }
}
