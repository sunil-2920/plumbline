import { EXERCISES, type ExerciseId } from '../analysis/exercises'
import { COACHED, isCoached } from '../coach/coach'
import type { Session } from '../workout/log'
import { INFO, type CoachId } from '../workout/moves'
import { setSeconds } from './dose'

export interface Item { id: ExerciseId; why: string }
/** A plan and the day it began. Older ones are kept so that past days are judged by the plan of that time. */
export interface Programme { from: string; items: Item[]; /** Left out because it hurt, or by choice. */ out: ExerciseId[]; unsteady: boolean }
/** One exercise on one day. `left` and `right` count sets; exercises without sides only use `left`. */
export interface Done { left: number; right: number; good: number; bad: number; ticked?: boolean }
export type Days = Record<string, Partial<Record<CoachId, Done>>>

/** Exercises that keep a streak going on a normal day. Small enough for a bad day. */
export const KEEP = 2
export const RETEST_DAYS = 14
export const ONE_LEG: ExerciseId[] = ['singleLeg', 'miniSquat', 'stepDown']
export const STARTER: Item[] = (['kneeToWall', 'wallAngel', 'sideStretch', 'gobletSquat', 'hinge'] as ExerciseId[]).map(id => ({ id, why: 'A gentle general start, until a check shows what suits you' }))

const PLANS = 'plumbline.daily', DAYS = 'plumbline.days'
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') } catch { return null } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private browsing: it lasts until the page closes */ } }
const real = (id: unknown): id is ExerciseId => typeof id === 'string' && Object.hasOwn(EXERCISES, id)
const known = (id: string): id is CoachId => Object.hasOwn(INFO, id)
export function loadProgrammes(): Programme[] {
  const v = read(PLANS)
  if (!Array.isArray(v)) return []
  return v.filter(p => p && /^\d{4}-\d\d-\d\d$/.test(p.from) && Array.isArray(p.items)).map(p => ({ from: p.from, items: p.items.filter((i: Item) => real(i?.id)), out: (Array.isArray(p.out) ? p.out : []).filter(real), unsteady: !!p.unsteady }))
}
export const saveProgrammes = (p: Programme[]) => write(PLANS, p.slice(-20))
export function loadDays(): Days { const v = read(DAYS); return v && typeof v === 'object' && !Array.isArray(v) ? v as Days : {} }
export const saveDays = (d: Days) => write(DAYS, Object.fromEntries(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-400)))
export const clearDaily = () => { try { localStorage.removeItem(PLANS); localStorage.removeItem(DAYS) } catch { /* nothing stored */ } }

/** The calendar day where the person is, not in UTC. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Midday, so clock changes never move a date. */
export const dateOf = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12) }
export const shift = (day: string, n: number) => { const d = dateOf(day); d.setDate(d.getDate() + n); return dayOf(d) }
export const between = (a: string, b: string) => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 86400000)

export function begin(all: Programme[], items: Item[], today: string, unsteady: boolean): Programme[] {
  const next = { from: today, items: items.filter(i => !(unsteady && ONE_LEG.includes(i.id))), out: [], unsteady }
  return [...all.filter(p => p.from < today), next]
}
export const planOn = (all: Programme[], day: string) => all.filter(p => p.from <= day).at(-1)
export const leaveOut = (all: Programme[], id: ExerciseId, out: boolean) => all.map((p, i) => (i < all.length - 1 ? p : { ...p, out: out ? [...new Set([...p.out, id])] : p.out.filter(x => x !== id) }))

export const setsOf = (id: CoachId) => Number(/^(\d+) (?:sets|holds)/.exec(INFO[id].dose)?.[1] ?? 1)
const everyDay = (id: ExerciseId) => /daily/.test(EXERCISES[id].dose)
/** What is due on a day. Strength and control work falls on days 1, 3 and 5 of each week of the plan, with rest between. */
export function due(all: Programme[], day: string): Item[] {
  const p = planOn(all, day)
  if (!p) return []
  const strong = [0, 2, 4].includes(between(p.from, day) % 7)
  return p.items.filter(i => !p.out.includes(i.id) && (strong || everyDay(i.id)))
}

/** Rough time for the full dose, with short rests. */
export function minutes(items: Item[]) {
  return Math.max(1, Math.round(items.reduce((n, { id }) => n + setsOf(id) * (setSeconds(id) + /* rest, getting into place and the countdown */ 34), 0) / 60))
}

const none = (): Done => ({ left: 0, right: 0, good: 0, bad: 0 })
/** Adds a coached set. Trying counts, even with form to fix, but barely starting does not. */
const tried = (set: { done: number; missed: number; target: number }) => (set.done + set.missed) * 2 >= set.target
export function addSet(days: Days, day: string, id: CoachId, side: 'L' | 'R', set: { done: number; missed: number; target: number }, /** The easier version counts as a set, but says nothing about form in the full one. */ easy = false): Days {
  if (!tried(set)) return days
  const d = { ...none(), ...days[day]?.[id] }, k = side === 'R' ? 'right' : 'left'
  return { ...days, [day]: { ...days[day], [id]: { ...d, [k]: d[k] + 1, good: d.good + (easy ? 0 : set.done), bad: d.bad + (easy ? 0 : set.missed) } } }
}
/** Adds a set done on the timer, which nobody judged. */
export function addTimed(days: Days, day: string, id: ExerciseId): Days { const d = { ...none(), ...days[day]?.[id] }; return { ...days, [day]: { ...days[day], [id]: { ...d, left: d.left + 1 } } } }
export function tick(days: Days, day: string, id: ExerciseId): Days {
  const d = { ...none(), ...days[day]?.[id] }
  return { ...days, [day]: { ...days[day], [id]: { ...d, ticked: !d.ticked } } }
}
/** Whole sets done: with two sides, both must be done. */
export const setsDone = (id: CoachId, d?: Done) => (!d ? 0 : d.ticked ? setsOf(id) : isCoached(id) && COACHED[id]!.sides ? Math.min(d.left, d.right) : d.left)
export const isDone = (id: CoachId, d?: Done) => setsDone(id, d) > 0
/** Every set of the day done. One set is enough for the streak, but not for a tick. */
export const isFull = (id: CoachId, d?: Done) => setsDone(id, d) >= setsOf(id)
export const doneOn = (days: Days, day: string) => (Object.keys(days[day] ?? {}) as CoachId[]).filter(id => known(id) && isDone(id, days[day][id]))

export type Mark = 'done' | 'rest' | 'missed' | 'open' | 'before'
/** Exercises that make a day count. The day a plan starts needs only one, so starting never takes away a day already earned. */
export const needed = (all: Programme[], day: string) => (planOn(all, day)?.from === day ? 1 : Math.min(KEEP, due(all, day).length || 1))
/** How a day went. `workouts` holds the days with a logged workout, which count as well. */
export function markOf(all: Programme[], days: Days, workouts: Set<string>, day: string, today: string): Mark {
  const n = doneOn(days, day).length, want = due(all, day).length
  if (workouts.has(day) || n >= needed(all, day)) return 'done'
  if (day > today || day === today) return want ? 'open' : planOn(all, day) ? 'rest' : 'before'
  return !planOn(all, day) ? 'before' : want ? 'missed' : 'rest'
}

export interface Streak { now: number; best: number; /** Whether the week's free day is used up. */ used: boolean }
/** Counts active days. Rest days are skipped, and one missed day in any seven is forgiven. */
export function streak(all: Programme[], days: Days, workouts: Set<string>, today: string): Streak {
  const first = [all[0]?.from, ...Object.keys(days), ...workouts].filter(d => d && d <= today).sort()[0]
  if (!first) return { now: 0, best: 0, used: false }
  let now = 0, best = 0, free = ''
  for (let d = first; d <= today; d = shift(d, 1)) {
    const m = markOf(all, days, workouts, d, today)
    if (m === 'done') best = Math.max(best, ++now)
    else if (m === 'missed' || m === 'before') {
      if (free && between(free, d) < 7) { now = 0; free = '' } else if (now) free = d
    }
  }
  return { now, best, used: now > 0 && !!free && between(free, today) < 7 }
}

/** Good-form share on the first and latest day of each coached exercise, from the daily plan, single exercises and workouts together. */
export function formChange(days: Days, workouts: Session[] = []) {
  const sums = new Map<CoachId, Map<string, { good: number; bad: number }>>()
  const add = (id: string, day: string, good: number, bad: number) => {
    if (!known(id) || !(good + bad > 0)) return
    const mine = sums.get(id) ?? new Map(), o = mine.get(day) ?? { good: 0, bad: 0 }
    sums.set(id, mine.set(day, { good: o.good + good, bad: o.bad + bad }))
  }
  for (const day of Object.keys(days)) for (const [id, d] of Object.entries(days[day])) add(id, day, d.good, d.bad)
  for (const w of workouts) for (const s of w.sets) {
    // Early logs counted every repetition in `done` and the good ones in `clean`. Without either number, form is unknown.
    const good = s.clean ?? s.done, missed = s.missed ?? (s.clean === undefined ? undefined : s.done - s.clean)
    if (missed !== undefined && tried({ done: good, missed, target: s.target })) add(s.move, dayOf(new Date(w.date)), good, missed)
  }
  return [...sums].map(([id, m]) => {
    const s = [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, d]) => ({ day, share: Math.round(100 * d.good / (d.good + d.bad)) }))
    return { id, times: s.length, first: s[0], last: s.at(-1)! }
  })
}
