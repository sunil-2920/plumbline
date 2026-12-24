import { useSyncExternalStore } from 'react'

/** Who shows the exercises. */
export type Person = 'man' | 'woman'
const KEY = 'plumbline.person', heard = new Set<() => void>()
const read = (): Person => { try { return localStorage.getItem(KEY) === 'woman' ? 'woman' : 'man' } catch { return 'man' } }
let now: Person | undefined
export const person = (): Person => (now ??= read())
export function choosePerson(p: Person) { now = p; try { localStorage.setItem(KEY, p) } catch { /* Private browsing: the choice lasts until the page closes. */ } heard.forEach(f => f()) }
export const usePerson = () => useSyncExternalStore(f => { heard.add(f); return () => { heard.delete(f) } }, person, () => 'man' as Person)
