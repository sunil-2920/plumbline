import type { ReactNode } from 'react'

export type Tab = 'today' | 'check' | 'train' | 'progress'
const TABS: { id: Tab; name: string; icon: ReactNode }[] = [
  { id: 'today', name: 'Today', icon: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M8.5 3v4M15.5 3v4M9 15l2 2 4-4" /></> },
  { id: 'check', name: 'Check', icon: <><circle cx="12" cy="5" r="2.2" /><path d="M5 10.5h14M12 10v5M12 15l-3.5 6M12 15l3.5 6" /></> },
  { id: 'train', name: 'Train', icon: <path d="M8 12h8M5.5 7v10M8 5.5v13M16 5.5v13M18.5 7v10M3 10v4M21 10v4" /> },
  { id: 'progress', name: 'Progress', icon: <path d="M4 20V4M4 20h16M8 15l3.5-4 3 2.5L20 7" /> },
]
export const Brand = ({ to }: { to: string }) => <a className="brand" href={to}><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="32" height="32" />Everform</a>

/** The half of Train that was open last, so the tab returns to it. */
let half = 'train'

/** The app's frame: tabs along the bottom on phones, down the left side on laptops. */
export function Shell({ tab, children }: { tab: Tab; children: ReactNode }) {
  const at = location.hash.slice(2); if (at === 'train' || at === 'exercises') half = at
  return <div className="app">
    <header className="top"><Brand to="#/today" />
      <nav aria-label="Main">{TABS.map(t => <a key={t.id} href={`#/${t.id === 'train' ? half : t.id}`} onClick={e => { if (location.hash === e.currentTarget.getAttribute('href')) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }) } }} aria-current={t.id === tab ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true">{t.icon}</svg>{t.name}</a>)}</nav>
      <a className="about" href="#/about">About</a></header>
    {children}
  </div>
}
