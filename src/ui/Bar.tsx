import type { ReactNode } from 'react'

/** The top of every screen: always in the same place, so moving around feels like staying in one app. */
export const Bar = ({ title, note, onBack, children }: { title?: string; note?: string; onBack?: () => void; children?: ReactNode }) => <header className="appbar">
  {onBack && <button className="round" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>}
  {title && <h1>{title}{note && <small>{note}</small>}</h1>}{children && <div className="baraside">{children}</div>}</header>
