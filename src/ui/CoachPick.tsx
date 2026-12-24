import { choosePerson, usePerson, type Person } from '../figure/person'

const WHO: [Person, string][] = [['man', 'Man'], ['woman', 'Woman']]
/** Chooses who shows the exercises, everywhere in the app. */
export function CoachPick() {
  const now = usePerson()
  return <div className="seg pick" role="group" aria-label="Who shows the exercises">{WHO.map(([p, name]) => <button key={p} aria-pressed={now === p} onClick={() => choosePerson(p)}>{name}</button>)}</div>
}
