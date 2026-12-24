import type { ReactNode } from 'react'

/** Everything that isn't needed while moving waits here, so the screen itself only has two buttons. */
export function PauseMenu({ again, onAgain, sound, onSound, onFlip, onExit, children, tracker }: { again: string; onAgain: () => void; sound: boolean; onSound: () => void; onFlip?: () => void; onExit: () => void; children?: ReactNode; tracker?: ReactNode }) {
  return <div className="pausemenu"><h2>Paused</h2>
    <button className="primary" onClick={onAgain}>{again}</button>{children}
    <button onClick={onSound} aria-pressed={sound}>Voice {sound ? 'on' : 'off'}</button>
    {onFlip && <button onClick={onFlip}>Flip camera</button>}
    <button onClick={onExit}>Exit</button>{tracker}</div>
}
