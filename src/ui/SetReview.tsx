import type { SetSummary } from '../coach/coach'

export interface DoneSet { side: string; sum: SetSummary }
const sum = (sets: DoneSet[], k: 'done' | 'missed') => sets.reduce((n, s) => n + s.sum[k], 0)
const triedIn = (sets: DoneSet[]) => sum(sets, 'done') + sum(sets, 'missed')
export const tipsOf = (sets: DoneSet[]) => [...new Map(sets.flatMap(s => s.sum.tips).sort((a, b) => b.count - a.count).map(t => [t.id, t])).values()]
/** One thing that really went well: better than last time, or something every repetition had. Nothing is made up. */
export function wentWell(now: DoneSet[], before: DoneSet[] = []) {
  const n = triedIn(now), b = triedIn(before), good = sum(now, 'done')
  if (b && n > 1 && good / n > sum(before, 'done') / b) return `Better: ${good} of ${n} counted, up from ${sum(before, 'done')} of ${b}.`
  const one = now.find(s => s.sum.well), all = now.every(s => s.sum.well === one?.sum.well)
  // What only one side did well is said of that side.
  return one && !all && one.side ? `${one.side.charAt(0).toUpperCase()}${one.side.slice(1)} side: ${one.sum.well!.charAt(0).toLowerCase()}${one.sum.well!.slice(1)}` : one?.sum.well
}

/** What went well and the one thing to change. */
export function SetReview({ sets, now, stuck = false, small = false }: { /** During a rest: the next step is already decided, so only the news is shown. */ small?: boolean; sets: DoneSet[]; /** How many of the last sets make up this turn: two for a left and a right. */ now: number; /** The correction didn’t work either, so make it easier instead of repeating it. */ stuck?: boolean }) {
  const mine = sets.slice(-now), good = sum(mine, 'done'), tried = triedIn(mine), tips = tipsOf(mine), well = wentWell(mine, sets.slice(-2 * now, -now))
  const u = sets[0].sum.mode === 'hold' ? ' s' : '', easier = mine.find(s => s.sum.easier)?.sum.easier, many = sets.length > 1
  const Title = small ? 'h2' : 'h1'
  return <>
    <Title>{stuck ? 'Let’s make it easier' : !tried ? 'I couldn’t see enough' : !sum(mine, 'missed') ? `${good}${u} counted. ${tips.length ? 'Nice work' : 'Good form'}` : !good ? `${tried}${u} tried. Now let’s make them count` : `${tried}${u} tried, ${good}${u} counted`}</Title>
    {!tried && <p>Try more light, a clearer view of your whole body, or a slightly bigger movement.</p>}
    {tried > 0 && <ul className="verdict">
      {stuck && easier && <li className="well"><small>Try this instead</small>{easier} Plenty of people start there.</li>}
      {well && <li className="well"><small>Went well</small>{well}</li>}
      {tips[0] ? <li className="fix"><small>{stuck ? 'Still the thing to fix' : 'Fix this next'}</small>{tips[0].tip}</li> : <li className="well"><small>To fix</small>Nothing the camera can see.</li>}</ul>}
    {easier && !stuck && !small && <p>Still hard? {easier} Good form at an easier level helps more.</p>}
    {(tips.length > 1 || many) && <details className="more"><summary>More about {many ? 'your sets' : 'this set'}</summary>
      {tips.length > 1 && <><p>Work on these after that:</p><ul>{tips.slice(1).map(t => <li key={t.id}>{t.tip}</li>)}</ul></>}
      {many && <table><thead><tr><th>Set</th><th>Counted</th><th>Not counted</th></tr></thead><tbody>{sets.map((s, i) => <tr key={i}><td>{i + 1}{s.side && `, ${s.side}`}</td><td>{s.sum.done}{u}</td><td>{s.sum.missed}{u}</td></tr>)}</tbody></table>}</details>}
  </>
}
