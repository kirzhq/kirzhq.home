import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  NotebookPen,
  Plus,
  Pencil,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import CalendarPage from './CalendarPage'

type Theme = 'light' | 'dark'
type CalendarEvent = { id: string; date: string; title: string }
type Note = { id: number; text: string; createdAt: string }
type Passkey = { credentialId: string; label: string | null; created: string | null; lastUsed: string | null; transports: string; backupEligible: boolean; backupState: boolean }

const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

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

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key)
    return stored ? JSON.parse(stored) as T : fallback
  } catch {
    return fallback
  }
}

function App() {
  const [now, setNow] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('home-theme') as Theme | null
    if (saved) return saved
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  })
  const [shownMonth, setShownMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [selectedDate, setSelectedDate] = useState(() => dateKey(now))
  const [events, setEvents] = useState<CalendarEvent[]>(() => readStorage('home-calendar-events', []))
  const [eventTitle, setEventTitle] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [noteText, setNoteText] = useState('')
  const [notesLoading, setNotesLoading] = useState(true)
  const [notesError, setNotesError] = useState('')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('home-theme', theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => localStorage.setItem('home-calendar-events', JSON.stringify(events)), [events])
  useEffect(() => {
    fetch('/api/notes')
      .then((response) => {
        if (!response.ok) throw new Error('Не удалось загрузить заметки')
        return response.json() as Promise<Note[]>
      })
      .then((items) => {
        setNotes(items)
        setNotesError('')
      })
      .catch(() => setNotesError('Не удалось загрузить заметки'))
      .finally(() => setNotesLoading(false))
  }, [])

  const time = useMemo(
    () => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(now),
    [now],
  )

  const calendarDays = useMemo(() => {
    const firstWeekday = (shownMonth.getDay() + 6) % 7
    const daysInMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + 1, 0).getDate()
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => new Date(shownMonth.getFullYear(), shownMonth.getMonth(), index + 1)),
    ]
  }, [shownMonth])

  const selectedEvents = events
    .filter((event) => event.date === selectedDate)
    .sort((left, right) => left.title.localeCompare(right.title, 'ru'))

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

  function addEvent(event: React.FormEvent) {
    event.preventDefault()
    const title = eventTitle.trim()
    if (!title) return
    setEvents((current) => [...current, { id: crypto.randomUUID(), date: selectedDate, title }])
    setEventTitle('')
  }

  function csrfToken() {
    const value = document.cookie.split('; ')
      .find((item) => item.startsWith('XSRF-TOKEN='))
      ?.split('=').slice(1).join('=')
    return value ? decodeURIComponent(value) : ''
  }

  async function addNote(event: React.FormEvent) {
    event.preventDefault()
    const text = noteText.trim()
    if (!text) return
    try {
      const response = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() },
        body: JSON.stringify({ text }),
      })
      if (!response.ok) throw new Error('Не удалось сохранить заметку')
      const created = await response.json() as Note
      setNotes((current) => [created, ...current])
      setNoteText('')
      setNotesError('')
    } catch {
      setNotesError('Не удалось сохранить заметку')
    }
  }

  async function deleteNote(id: number) {
    try {
      const response = await fetch(`/api/notes/${id}`, {
        method: 'DELETE',
        headers: { 'X-XSRF-TOKEN': csrfToken() },
      })
      if (!response.ok) throw new Error('Не удалось удалить заметку')
      setNotes((current) => current.filter((item) => item.id !== id))
      setNotesError('')
    } catch {
      setNotesError('Не удалось удалить заметку')
    }
  }

  if (window.location.pathname === '/calendar') {
    return <CalendarPage theme={theme} setTheme={setTheme} />
  }
  if (window.location.pathname === '/security') {
    return <SecurityPage theme={theme} setTheme={setTheme} />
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
          <button className="icon-button" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}>
            {theme === 'dark' ? <Sun size={21} /> : <Moon size={21} />}
          </button>
          <a className="icon-button" href="/security" aria-label="Безопасность и passkey"><KeyRound size={21} /></a>
          <button className="icon-button" type="button" onClick={signOut} aria-label="Выйти"><LogOut size={20} /></button>
          <span className="avatar">К</span>
        </div>
      </header>

      <main>
        <section className="welcome">
          <div>
            <p className="eyebrow">{formatDate(now)}</p>
            <h1>{greeting(now.getHours())}, Кирилл</h1>
            <p className="welcome-copy">Финансы, планы и записи — без лишних переходов.</p>
          </div>
          <div className="clock" aria-label={`Текущее время ${time}`}>
            <span className="clock-top"><span className="clock-icon"><Clock3 size={19} /></span><small>Москва · сейчас</small></span>
            <strong>{time}</strong>
            <span className="clock-scale" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></span>
          </div>
        </section>

        <section aria-labelledby="services-title">
          <div className="section-heading">
            <div><p className="eyebrow">Приложения</p><h2 id="services-title">Сервисы</h2></div>
          </div>
          <div className="service-grid compact">
            <a className="service-card available" href="https://fin.kirzhq.ru">
              <span className="service-icon violet"><CircleDollarSign size={26} /></span>
              <div className="card-copy"><h3>Финансы</h3><p>Расходы, доходы, долги и автомобиль</p></div>
              <span className="card-action">Открыть сервис <ArrowUpRight size={18} /></span>
            </a>
            <a className="service-card available mail-card" href="https://mail.kirzhq.ru">
              <span className="service-icon coral"><Mail size={26} /></span>
              <div className="card-copy"><h3>Почта</h3><p>Читать и отправлять письма с личного домена через Mail.ru.</p></div>
              <span className="card-action">Открыть почту <ArrowUpRight size={18} /></span>
            </a>
          </div>
        </section>

        <section className="workspace-grid">
          <article className="workspace-card calendar-card">
            <div className="widget-heading">
              <a className="calendar-open-link" href="/calendar"><span className="widget-icon blue"><CalendarDays size={21} /></span><div><p className="eyebrow">Планы</p><h2>Календарь</h2></div></a>
              <div className="month-switcher">
                <button type="button" onClick={() => setShownMonth(new Date(shownMonth.getFullYear(), shownMonth.getMonth() - 1, 1))} aria-label="Предыдущий месяц"><ArrowLeft size={18} /></button>
                <strong>{new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(shownMonth)}</strong>
                <button type="button" onClick={() => setShownMonth(new Date(shownMonth.getFullYear(), shownMonth.getMonth() + 1, 1))} aria-label="Следующий месяц"><ArrowRight size={18} /></button>
              </div>
            </div>
            <div className="calendar">
              {weekDays.map((day) => <span className="weekday" key={day}>{day}</span>)}
              {calendarDays.map((date, index) => date ? (
                <button type="button" key={dateKey(date)}
                  className={`${dateKey(date) === selectedDate ? 'selected' : ''} ${dateKey(date) === dateKey(now) ? 'today' : ''}`}
                  onClick={() => setSelectedDate(dateKey(date))}>
                  <span>{date.getDate()}</span>
                  {events.some((event) => event.date === dateKey(date)) && <i />}
                </button>
              ) : <span className="calendar-empty" key={`empty-${index}`} />)}
            </div>
            <div className="day-agenda">
              <div className="agenda-title">
                <strong>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(new Date(`${selectedDate}T12:00:00`))}</strong>
                <span>{selectedEvents.length ? `${selectedEvents.length} событий` : 'Планов пока нет'}</span>
              </div>
              {selectedEvents.map((item) => <div className="agenda-item" key={item.id}><i /><span>{item.title}</span><button type="button" onClick={() => setEvents((current) => current.filter((event) => event.id !== item.id))} aria-label="Удалить событие"><Trash2 size={15} /></button></div>)}
              <form className="inline-add" onSubmit={addEvent}>
                <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} placeholder="Добавить событие на выбранный день" />
                <button type="submit" aria-label="Добавить"><Plus size={19} /></button>
              </form>
            </div>
          </article>

          <article className="workspace-card notes-card">
            <div className="widget-heading">
              <div><span className="widget-icon mint"><NotebookPen size={21} /></span><div><p className="eyebrow">Личное</p><h2>Заметки</h2></div></div>
              <span className="item-count">{notes.length}</span>
            </div>
            <form className="note-editor" onSubmit={addNote}>
              <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Запиши мысль, список покупок или важную информацию…" />
              <button type="submit"><Plus size={18} /> Сохранить заметку</button>
            </form>
            <div className="saved-notes">
              <div className="saved-notes-title"><strong>Сохранённые</strong><span>{notesLoading ? 'Загрузка…' : notes.length ? 'Новые сверху' : 'Пока пусто'}</span></div>
              {notesError && <p className="notes-error">{notesError}</p>}
              {notes.map((note) => (
                <article className="note-item" key={note.id}>
                  <p>{note.text}</p>
                  <footer><time>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(note.createdAt))}</time>
                    <button type="button" onClick={() => void deleteNote(note.id)} aria-label="Удалить заметку"><Trash2 size={15} /></button>
                  </footer>
                </article>
              ))}
            </div>
          </article>
        </section>
      </main>

      <footer className="site-footer"><span>home.kirzhq.ru</span><span>Личное пространство</span></footer>
    </div>
  )
}

function SecurityPage({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [username, setUsername] = useState('')
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadSecurity() {
    setLoading(true)
    try {
      const [sessionResponse, passkeysResponse] = await Promise.all([
        fetch('/api/auth/session'), fetch('/api/security/passkeys'),
      ])
      if (!sessionResponse.ok || !passkeysResponse.ok) throw new Error()
      const session = await sessionResponse.json() as { username: string }
      setUsername(session.username)
      setPasskeys(await passkeysResponse.json() as Passkey[])
      setError('')
    } catch {
      setError('Не удалось загрузить настройки безопасности')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadSecurity() }, [])

  function csrf() {
    const value = document.cookie.split('; ').find((item) => item.startsWith('XSRF-TOKEN='))?.split('=').slice(1).join('=')
    return value ? decodeURIComponent(value) : ''
  }

  async function renamePasskey(passkey: Passkey, index: number) {
    const label = window.prompt('Название passkey', passkey.label || `Passkey ${index + 1}`)
    if (label == null) return
    const response = await fetch('/api/security/passkeys', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf() },
      body: JSON.stringify({ credentialId: passkey.credentialId, label }),
    })
    if (!response.ok) return setError('Не удалось переименовать passkey')
    await loadSecurity()
  }

  async function deletePasskey(passkey: Passkey, index: number) {
    if (!window.confirm(`Удалить «${passkey.label || `Passkey ${index + 1}`}»? На этом устройстве вход с ним перестанет работать.`)) return
    const response = await fetch('/api/security/passkeys', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf() },
      body: JSON.stringify({ credentialId: passkey.credentialId }),
    })
    if (!response.ok) return setError('Не удалось удалить passkey')
    await loadSecurity()
  }

  return <div className="security-shell">
    <header className="security-topbar">
      <a className="security-back" href="/"><ArrowLeft size={20} /> Мой дом</a>
      <button className="icon-button" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Сменить тему">
        {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      </button>
    </header>
    <main className="security-main">
      <div className="security-heading"><span><ShieldCheck size={27} /></span><div><p className="eyebrow">Учётная запись</p><h1>Безопасность</h1><p>Управление способами входа для всех сервисов kirzhq.ru.</p></div></div>
      {error && <p className="security-error">{error}</p>}
      <section className="security-account-card"><div><span>Имя пользователя</span><strong>{username || '—'}</strong></div><small>Используется для резервного входа по логину и паролю</small></section>
      <section className="security-passkeys-card">
        <div className="security-section-title"><div><h2>Passkey</h2><p>Face ID, Touch ID и ключи безопасности</p></div><a href="/webauthn/register"><Plus size={18} /> Добавить passkey</a></div>
        {loading ? <p className="security-empty">Загрузка…</p> : passkeys.length === 0 ? <p className="security-empty">Passkey пока не добавлены</p> : <div className="passkey-list">{passkeys.map((passkey, index) => <article key={passkey.credentialId} className="passkey-item">
          <span className="passkey-icon"><KeyRound size={21} /></span>
          <div><strong>{passkey.label || `Passkey ${index + 1}`}</strong><small>{passkey.lastUsed ? `Последний вход: ${formatSecurityDate(passkey.lastUsed)}` : passkey.created ? `Добавлен: ${formatSecurityDate(passkey.created)}` : 'Зарегистрированный ключ входа'}</small></div>
          <div className="passkey-actions"><button onClick={() => void renamePasskey(passkey, index)} aria-label="Переименовать"><Pencil size={17} /></button><button className="danger" onClick={() => void deletePasskey(passkey, index)} aria-label="Удалить"><Trash2 size={17} /></button></div>
        </article>)}</div>}
      </section>
    </main>
  </div>
}

function formatSecurityDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
}

export default App
