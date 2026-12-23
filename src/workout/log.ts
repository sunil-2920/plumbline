import type { MoveId } from './moves'
import { MOVES } from './moves'

export type Unit = 'kg' | 'lb'
export interface LoggedSet { move: MoveId; /** Good repetitions, or seconds held in good form. */ done: number; target: number; /** How many did not count because of their form. */ missed?: number; /** Only in sets from before bad repetitions stopped counting: how many of `done` were good. */ clean?: number; /** 0 means body weight only. */ weight: number; unit: Unit }
export interface Session { date: string; sets: LoggedSet[] }
export interface Choice { on: boolean; sets: number; target: number; weight: number }
export interface Plan { unit: Unit; rest: number; moves: Record<MoveId, Choice> }

const LOG = 'plumbline.workouts', PLAN = 'plumbline.workoutPlan'
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* private browsing: the workout still runs, it just isn't kept */ } }

export const sessions = (): Session[] => { const v = read(LOG); return Array.isArray(v) ? v : [] }
/** Adds a session, or replaces the one with the same start time, so each set can be saved as it is done. */
export const saveSession = (s: Session) => { const next = [...sessions().filter(o => o.date !== s.date), s].slice(-200); write(LOG, next); return next }
export const removeSession = (date: string) => { const next = sessions().filter(o => o.date !== date); write(LOG, next); return next }

export const IDS = Object.keys(MOVES) as MoveId[]
export const DEFAULT_PLAN: Plan = { unit: 'kg', rest: 90, moves: Object.fromEntries(IDS.map(id => [id, { on: id === 'squat' || id === 'pushup' || id === 'plank', sets: 3, target: MOVES[id].target, weight: 0 }])) as Plan['moves'] }
export const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo)
export function loadPlan(): Plan {
  const v = read(PLAN) as Partial<Plan> | null
  if (!v || typeof v !== 'object') return DEFAULT_PLAN
  return { unit: v.unit === 'lb' ? 'lb' : 'kg', rest: clamp(Number(v.rest ?? 90), 15, 300), moves: Object.fromEntries(IDS.map(id => { const d = DEFAULT_PLAN.moves[id], m = { ...d, ...v.moves?.[id] }; return [id, { on: !!m.on, sets: clamp(Math.round(m.sets), 1, 8), target: clamp(Math.round(m.target), 1, 180), weight: clamp(m.weight, 0, 500) }] })) as Plan['moves'] }
}
export const savePlan = (p: Plan) => write(PLAN, p)

export const lastTime = (all: Session[], move: MoveId) => { const s = [...all].reverse().find(x => x.sets.some(y => y.move === move)); return s && { date: s.date, sets: s.sets.filter(x => x.move === move) } }
const word = (move: MoveId, n: number) => `${n}${MOVES[move].unit === 's' ? ' s' : ''}`
export const setText = (s: LoggedSet) => `${word(s.move, s.done)}${s.weight ? ` at ${s.weight} ${s.unit}` : ''}`

/** One cautious suggestion from the last time this was done. The camera cannot feel effort, so it never insists. */
export function advice(move: MoveId, sets: LoggedSet[]): string {
  const tried = sets.reduce((a, s) => a + s.done + (s.missed ?? 0), 0), good = sets.reduce((a, s) => a + (s.clean ?? s.done), 0) / tried
  if (!tried) return ''
  const m = MOVES[move], heavy = sets.some(s => s.weight > 0)
  if (good < 0.6) return heavy ? 'Form slipped last time, so use the same weight or less.' : 'Form slipped last time, so aim for fewer, cleaner ones.'
  if (sets.some(s => s.done < s.target)) return 'You stopped short of the target last time, so repeat it.'
  if (sets.length < 2 || good < 0.85) return 'Repeat this until almost every one is clean.'
  if (!heavy) return m.unit === 's' ? `If it felt comfortable, try ${sets[0].target + 5} s.` : `If it felt comfortable, try ${sets[0].target + 2} reps.`
  const top = Math.max(...sets.map(s => s.weight)), unit = sets[0].unit
  return `If it felt comfortable, try ${top + (unit === 'kg' ? (move === 'squat' || move === 'rdl' ? 2.5 : 1) : move === 'squat' || move === 'rdl' ? 5 : 2.5)} ${unit}.`
}
