import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  Clock3,
  Mail,
  Moon,
  NotebookPen,
  KeyRound,
  LogOut,
  Sparkles,
  Sun,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { LucideIcon } from 'lucide-react'

type Theme = 'light' | 'dark'
type Service = {
  name: string
  description: string
  href?: string
  icon: LucideIcon
  color: string
  status: string
  active: boolean
}

const services: Service[] = [
  {
    name: 'Финансы',
    description: 'Расходы, доходы, долги и автомобиль',
    href: 'https://fin.kirzhq.ru',
    icon: CircleDollarSign,
    color: 'violet',
    status: 'Работает',
    active: true,
  },
  {
    name: 'Календарь',
    description: 'События и планы в одном месте',
    icon: CalendarDays,
    color: 'blue',
    status: 'Скоро',
    active: false,
  },
  {
    name: 'Почта',
    description: 'Письма с личного домена',
    icon: Mail,
    color: 'coral',
    status: 'Скоро',
    active: false,
  },
  {
    name: 'Заметки',
    description: 'Мысли, списки и быстрые записи',
    icon: NotebookPen,
    color: 'mint',
    status: 'Скоро',
    active: false,
  },
]

function greeting(hour: number) {
  if (hour < 6) return 'Доброй ночи'
  if (hour < 12) return 'Доброе утро'
  if (hour < 18) return 'Добрый день'
  return 'Добрый вечер'
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

function App() {
  const [now, setNow] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('home-theme') as Theme | null
    if (saved) return saved
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('home-theme', theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const time = useMemo(
    () => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(now),
    [now],
  )

  async function signOut() {
    const token = document.cookie.split('; ')
      .find((item) => item.startsWith('XSRF-TOKEN='))
      ?.split('=').slice(1).join('=')
    await fetch('/logout', {
      method: 'POST',
      headers: token ? { 'X-XSRF-TOKEN': decodeURIComponent(token) } : {},
    })
    window.location.assign('/login')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="На главную">
          <span className="brand-mark"><Sparkles size={22} /></span>
          <span>Мой дом</span>
        </a>
        <div className="topbar-actions">
          <span className="status-pill"><i /> Всё работает</span>
          <button
            className="icon-button"
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          >
            {theme === 'dark' ? <Sun size={21} /> : <Moon size={21} />}
          </button>
          <a className="icon-button" href="/webauthn/register" aria-label="Управление Touch ID">
            <KeyRound size={21} />
          </a>
          <button className="icon-button" type="button" onClick={signOut} aria-label="Выйти">
            <LogOut size={20} />
          </button>
          <span className="avatar">К</span>
        </div>
      </header>

      <main>
        <section className="welcome">
          <div>
            <p className="eyebrow">{formatDate(now)}</p>
            <h1>{greeting(now.getHours())}, Кирилл</h1>
            <p className="welcome-copy">Все важные сервисы собраны в одном спокойном месте.</p>
          </div>
          <div className="clock" aria-label={`Текущее время ${time}`}>
            <Clock3 size={24} />
            <span>{time}</span>
          </div>
        </section>

        <section aria-labelledby="services-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Пространство</p>
              <h2 id="services-title">Сервисы</h2>
            </div>
            <span className="service-count">1 из 4 подключён</span>
          </div>

          <div className="service-grid">
            {services.map(({ name, description, href, icon: Icon, color, status, active }) => {
              const content = (
                <>
                  <div className="card-top">
                    <span className={`service-icon ${color}`}><Icon size={26} /></span>
                    <span className={`card-status ${active ? 'active' : ''}`}>
                      {active && <Check size={13} />}
                      {status}
                    </span>
                  </div>
                  <div className="card-copy">
                    <h3>{name}</h3>
                    <p>{description}</p>
                  </div>
                  <span className="card-action">
                    {active ? 'Открыть' : 'В разработке'}
                    {active && <ArrowUpRight size={18} />}
                  </span>
                </>
              )

              return active ? (
                <a className="service-card available" href={href!} key={name}>{content}</a>
              ) : (
                <article className="service-card" key={name}>{content}</article>
              )
            })}
          </div>
        </section>

        <section className="summary-panel">
          <div>
            <span className="summary-icon"><CircleDollarSign size={24} /></span>
            <div>
              <p className="eyebrow">Быстрый переход</p>
              <h2>Мои финансы</h2>
              <p>Продолжить вести расходы и контролировать бюджет.</p>
            </div>
          </div>
          <a href="https://fin.kirzhq.ru">
            Перейти к финансам
            <ArrowUpRight size={18} />
          </a>
        </section>
      </main>

      <footer>
        <span>home.kirzhq.ru</span>
        <span>Личное пространство</span>
      </footer>
    </div>
  )
}

export default App
