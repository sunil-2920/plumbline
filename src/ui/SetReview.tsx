import type { SetSummary } from '../coach/coach'

export interface DoneSet { side: string; sum: SetSummary }

/** What went well, what to change, and what the camera could not judge. */
export function SetReview({ name, sets, blind }: { name: string; sets: DoneSet[]; blind: string }) {
  const seen = sets.filter(s => s.sum.done > 0 || s.sum.missed > 0), clean = seen.length > 0 && seen.every(s => !s.sum.tips.length)
  const tips = [...new Map(seen.flatMap(s => s.sum.tips).sort((a, b) => b.count - a.count).map(t => [t.id, t])).values()]
  const easier = seen.find(s => s.sum.easier)?.sum.easier
  return <>
    <h1>{!seen.length ? 'I couldn’t see enough' : clean ? 'Good form' : tips.length > 1 ? `${tips.length} things to fix` : 'One thing to fix'}</h1>
    <p>{!seen.length ? 'No clear repetition or hold was seen. Try more light, a clearer view of your whole body, or a slightly bigger movement.' : clean ? `${name}: nothing the camera can see needed correcting.` : `${name}. ${tips.length > 1 ? 'Start with the first one, and fix it' : 'Fix it'} before you do more.`}</p>
    {seen.length > 0 && <table><thead><tr><th>Set</th><th>Counted</th><th>Not counted</th></tr></thead><tbody>{sets.map((s, i) => { const u = s.sum.mode === 'hold' ? ' s' : ''; return <tr key={i}><td>{i + 1}{s.side && `, ${s.side}`}</td><td>{s.sum.done}{u} of {s.sum.target}{u}</td><td>{s.sum.missed}{u}</td></tr> })}</tbody></table>}
    {seen.some(s => s.sum.missed > 0) && <p>{seen[0].sum.mode === 'hold' ? 'The timer only runs while your form is good.' : 'Only repetitions with good form count.'}</p>}
    {tips.length > 0 && <ol className="tips">{tips.map(t => <li key={t.id}>{t.tip}</li>)}</ol>}
    {easier && <p className="notice"><b>Make it easier next time.</b> {easier} Good form at an easier level helps more than poor form at a harder one.</p>}
    <p className="quiet"><b>Not checked:</b> {blind}</p>
  </>
}
