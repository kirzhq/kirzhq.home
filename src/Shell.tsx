import { ArrowUpRight, CalendarDays, GraduationCap, House, LogOut, Mail, Moon, MoreHorizontal, NotebookPen, ShieldCheck, Sun, Wallet, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'

export type Section = 'today' | 'calendar' | 'notes' | 'learn' | 'security'
type Theme = 'light' | 'dark'

const main: { id: Section; href: string; label: string; icon: ReactNode }[] = [
  { id: 'today', href: '/', label: 'Сегодня', icon: <House size={19} /> },
  { id: 'calendar', href: '/calendar', label: 'Календарь', icon: <CalendarDays size={19} /> },
  { id: 'notes', href: '/notes', label: 'Заметки', icon: <NotebookPen size={19} /> },
  { id: 'learn', href: '/learn/', label: 'Учёба', icon: <GraduationCap size={19} /> },
]
const services = [
  { href: 'https://fin.kirzhq.ru', label: 'Финансы', icon: <Wallet size={19} /> },
  { href: 'https://mail.kirzhq.ru', label: 'Почта', icon: <Mail size={19} /> },
]

export default function Shell({ active, theme, onToggleTheme, onSignOut, noteCount, fullBleed = false, children }: {
  active: Section
  theme: Theme
  onToggleTheme: () => void
  onSignOut: () => void
  noteCount?: number
  fullBleed?: boolean
  children: ReactNode
}) {
  const [moreOpen, setMoreOpen] = useState(false)
  const themeLabel = theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'
  const themeIcon = theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />

  return <div className="sh-app">
    <aside className="sh-side" aria-label="Разделы">
      <a className="sh-brand" href="/"><span className="sh-mark" aria-hidden="true"><svg viewBox="0 0 64 64" width="18" height="18"><path d="M15 29.5 32 16l17 13.5V47a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3z" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" /><path d="M27.5 50V39.5h9V50" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" /></svg></span>Мой дом</a>
      <nav className="sh-nav" aria-label="Основное">
        {main.map((item) => <a key={item.id} href={item.href} aria-current={active === item.id ? 'page' : undefined}>
          {item.icon}{item.label}{item.id === 'notes' && noteCount ? <span className="sh-count">{noteCount}</span> : null}
        </a>)}
        <p className="sh-label">Сервисы</p>
        {services.map((item) => <a key={item.href} href={item.href}>{item.icon}{item.label}<ArrowUpRight className="sh-ext" size={14} /></a>)}
      </nav>
      <div className="sh-foot">
        <a href="/security" aria-current={active === 'security' ? 'page' : undefined}><ShieldCheck size={19} />Безопасность</a>
        <button type="button" onClick={onToggleTheme}>{themeIcon}{themeLabel}</button>
        <button type="button" onClick={onSignOut}><LogOut size={19} />Выйти</button>
      </div>
    </aside>

    <main className={`sh-main${fullBleed ? ' full' : ''}`}>{children}</main>

    <nav className="sh-tabbar" aria-label="Разделы">
      {main.map((item) => <a key={item.id} href={item.href} aria-current={active === item.id ? 'page' : undefined}>{item.icon}<span>{item.label}</span></a>)}
      <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)} className={active === 'security' ? 'current' : ''}><MoreHorizontal size={19} /><span>Ещё</span></button>
    </nav>

    {moreOpen && <div className="sh-sheet-overlay" onMouseDown={(event) => event.target === event.currentTarget && setMoreOpen(false)}>
      <section className="sh-sheet" role="dialog" aria-modal="true" aria-label="Ещё">
        <header><strong>Ещё</strong><button type="button" onClick={() => setMoreOpen(false)} aria-label="Закрыть"><X size={19} /></button></header>
        {services.map((item) => <a key={item.href} href={item.href}>{item.icon}{item.label}<ArrowUpRight className="sh-ext" size={15} /></a>)}
        <a href="/security"><ShieldCheck size={19} />Безопасность</a>
        <button type="button" onClick={() => { onToggleTheme(); setMoreOpen(false) }}>{themeIcon}{themeLabel}</button>
        <button type="button" onClick={onSignOut}><LogOut size={19} />Выйти</button>
      </section>
    </div>}
  </div>
}
