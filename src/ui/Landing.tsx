import { useEffect, useState } from 'react'
import { COACHED } from '../coach/coach'
import { MOVES, type MoveId } from '../workout/moves'
import { Figure } from './Figure'
import { GROUPS } from './groups'
import { Brand } from './Shell'

const LOOP = 3.4 // seconds in one repetition of the demonstration
/** The coach at work: good repetitions count, the third does not. */
function HeroDemo() {
  const [now, setNow] = useState({ n: 0, bad: false, end: false })
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => {
      const s = performance.now() / 1000, rep = Math.floor(s / LOOP) % 9, end = s % LOOP > 1.5, bad = rep === 2, n = (rep > 2 ? rep - 1 : Math.min(rep, 2)) + (end && !bad ? 1 : 0)
      setNow(o => (o.n === n && o.bad === bad && o.end === end ? o : { n, bad, end }))
    }, 100)
    return () => clearInterval(t)
  }, [])
  const no = now.bad && now.end
  return <div className={`stand ${no ? 'no' : ''}`}><i className="plumb" aria-hidden="true" />
    <Figure id="squatSide" exercise="squat" wrong={now.bad} label="A 3D person squatting while the app counts the good repetitions" />
    <p className="verdict" aria-hidden="true">{no ? <><b>Not counted</b> Chest up</> : <><b>{now.n} of 8</b> Good form</>}</p></div>
}

/** Pick an exercise and see good form, the usual mistake, and what the coach listens for. */
function Try() {
  const [id, setId] = useState<MoveId>('pushup'), cues = [...new Set(COACHED[id]!.faults.map(f => f.cue))]
  return <div className="try"><div className="presets" role="group" aria-label="Exercise">{(Object.keys(MOVES) as MoveId[]).map(m => <button key={m} aria-pressed={m === id} onClick={() => setId(m)}>{MOVES[m].name}</button>)}</div>
    <div className="trygrid"><Figure key={id} detail id={COACHED[id]!.like('L')} exercise={id} label={`Demonstration: ${MOVES[id].name}`} />
      <div><h3>What you’ll hear when it slips</h3><ul className="cues">{cues.map(c => <li key={c}>{c}</li>)}</ul>
        <h3>What the camera can’t judge</h3><p>{COACHED[id]!.blind}</p></div></div></div>
}

const ASK: [string, string][] = [
  ['Is my video recorded or sent anywhere?', 'No. Your device analyses the picture as it arrives and then drops it. Your results stay on your device.'],
  ['What do I need?', 'A phone or laptop with a camera, 2 to 3 metres of space and good light. A chair helps for some checks. You don’t need any gym equipment to start.'],
  ['Does it replace a physiotherapist?', 'No. It shows movement patterns, not a diagnosis. If you have pain, numbness, weakness or a recent injury, see a professional first.'],
  ['How strict is the coach?', 'A repetition with poor form isn’t counted, and it tells you why. You don’t need perfect angles, because each limit leaves room for different bodies.'],
  ['What does it cost?', 'Nothing. You don’t need an account either.'],
]

export function Landing({ returning }: { returning: boolean }) {
  const open = returning ? '#/today' : '#/check'
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return <div className="land">
    <section className="hero"><header className="landtop"><Brand to="#/about" /><nav aria-label="On this page"><button onClick={() => jump('how')}>How it works</button><button onClick={() => jump('checks')}>What it checks</button><button onClick={() => jump('questions')}>Questions</button></nav><a className="btn quietbtn" href="#/today">Open the app</a></header>
      <div className="herogrid"><div className="pitch"><h1>See how your body moves. Then move better.</h1>
        <p>Stand in front of your camera. Everform measures how you move, builds your daily plan, and corrects your form while you train.</p>
        <p className="cta"><a className="btn hot-btn" href={open}>{returning ? 'Go to today’s plan' : 'Check how I move'}</a><a className="btn" href="#/exercises">Try one exercise</a></p>
        <p className="small">Free, with no account. Your video never leaves your device.</p></div>
        <HeroDemo /></div></section>

    <section className="band" id="how"><h2>From one check to a daily habit</h2>
      <ol className="steps">
        <li><div className="pic"><Figure id="overhead" label="A 3D person reaching overhead" /></div><h3>Check</h3><p>Follow a voice through simple movements: a squat, a reach, a few steps. The app measures your joints and shows what looks stiff or uneven.</p></li>
        <li><div className="pic"><Figure id="ankleL" exercise="kneeToWall" label="A 3D person doing knee-to-wall rocks" /></div><h3>Plan</h3><p>You get up to six exercises chosen for what it found, spread over the week with rest days. Two are enough to keep your streak.</p></li>
        <li><div className="pic"><Figure id="press" exercise="press" label="A 3D person pressing dumbbells overhead" /></div><h3>Train</h3><p>Exercise on camera. The coach counts out loud, corrects you as you move and times your rest, so your hands stay free.</p></li>
      </ol></section>

    <section className="band white"><h2>Only good repetitions count</h2><p className="lede">Pick an exercise, switch to the common mistake, and drag the person to see it from any side.</p><Try /></section>

    <section className="band tint" id="checks"><h2>What it checks</h2><p className="lede">Do them all for a full picture, or only your upper or lower body.</p>
      <dl className="checks">{GROUPS.map(g => <div key={g.name}><dt>{g.name}</dt><dd>{g.what}</dd></div>)}</dl></section>

    <section className="band two"><div><h2>Honest about its limits</h2><p>One camera can’t see everything, and the app says so when it isn’t sure.</p></div>
      <ul className="limits"><li><b>It can’t see a rounded back.</b> Good marks don’t mean a heavy lift is safe.</li><li><b>It can’t feel.</b> Only you know if something hurts, so there’s always a stop button.</li><li><b>It’s an early version.</b> The exercises and limits haven’t been reviewed by a physiotherapist yet.</li></ul></section>

    <section className="band white" id="questions"><h2>Questions</h2><div className="faq">{ASK.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>

    <section className="band last"><h2>Your first check starts with standing still</h2><p className="cta"><a className="btn hot-btn" href={open}>{returning ? 'Go to today’s plan' : 'Check how I move'}</a></p></section>
    <footer className="foot"><Brand to="#/about" /><p>Movement and fitness guidance, not medical advice. Stop if anything hurts. <a href="privacy.html">Privacy</a></p></footer>
  </div>
}
