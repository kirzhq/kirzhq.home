import {
  ArrowLeft,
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
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import CalendarPage from './CalendarPage'

type Theme = 'light' | 'dark'
type CalendarEvent = { id: string; summary?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string } }
type Note = { id: number; text: string; createdAt: string }
type Passkey = { credentialId: string; label: string | null; created: string | null; lastUsed: string | null; transports: string; backupEligible: boolean; backupState: boolean }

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

function App() {
  const [now, setNow] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('home-theme') as Theme | null
    if (saved) return saved
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  })
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventsError, setEventsError] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [noteText, setNoteText] = useState('')
  const [notesLoading, setNotesLoading] = useState(true)
  const [notesError, setNotesError] = useState('')
  const [notesOpen, setNotesOpen] = useState(false)
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null)
  const [editingNote, setEditingNote] = useState(false)
  const [editingNoteText, setEditingNoteText] = useState('')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('home-theme', theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 1)
    const query = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString() })
    fetch(`/api/calendar/events?${query}`)
      .then((response) => {
        if (!response.ok) throw new Error()
        return response.json() as Promise<{ items?: CalendarEvent[] }>
      })
      .then((body) => { setEvents(body.items ?? []); setEventsError('') })
      .catch(() => setEventsError('Не удалось загрузить расписание'))
      .finally(() => setEventsLoading(false))
  }, [dateKey(now)])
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

  const todayEvents = [...events].sort((left, right) =>
    new Date(left.start.dateTime ?? `${left.start.date}T00:00:00`).getTime() - new Date(right.start.dateTime ?? `${right.start.date}T00:00:00`).getTime())
  const selectedNote = notes.find((note) => note.id === selectedNoteId) ?? notes[0] ?? null

  function openNotes() {
    setSelectedNoteId((current) => current ?? notes[0]?.id ?? null)
    setNotesOpen(true)
  }

  function selectNote(id: number) { setSelectedNoteId(id); setEditingNote(false) }
  function startEditingNote(note: Note) { setEditingNoteText(note.text); setEditingNote(true) }
  async function saveEditedNote() {
    if (!selectedNote || !editingNoteText.trim()) return
    try {
      const response = await fetch(`/api/notes/${selectedNote.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ text: editingNoteText }) })
      if (!response.ok) throw new Error()
      const updated = await response.json() as Note
      setNotes((current) => current.map((note) => note.id === updated.id ? updated : note))
      setEditingNote(false); setNotesError('')
    } catch { setNotesError('Не удалось сохранить изменения') }
  }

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
          <div className="home-grid">
            <a className="service-card available" href="https://fin.kirzhq.ru">
              <span className="service-icon violet"><CircleDollarSign size={26} /></span>
              <div className="card-copy"><h3>Финансы</h3><p>Расходы, доходы, долги и автомобиль</p></div>
              <span className="card-action">Открыть сервис <ArrowUpRight size={18} /></span>
            </a>

            <article className="workspace-card calendar-card">
            <div className="widget-heading">
              <a className="calendar-open-link" href="/calendar"><span className="widget-icon blue"><CalendarDays size={21} /></span><div><p className="eyebrow">Планы</p><h2>Сегодня</h2></div></a>
              <a className="today-calendar-link" href="/calendar">В календарь <ArrowUpRight size={17} /></a>
            </div>
            <div className="today-date"><strong>{now.getDate()}</strong><span>{new Intl.DateTimeFormat('ru-RU', { weekday: 'long', month: 'long' }).format(now)}</span></div>
            <div className="today-events">
              {eventsLoading && <p className="today-events-state">Загружаю расписание…</p>}
              {eventsError && <p className="today-events-state error">{eventsError}</p>}
              {!eventsLoading && !eventsError && !todayEvents.length && <p className="today-events-state">На сегодня событий нет</p>}
              {todayEvents.map((item) => {
                const allDay = !item.start.dateTime
                const start = new Date(item.start.dateTime ?? `${item.start.date}T00:00:00`)
                const end = new Date(item.end.dateTime ?? `${item.end.date}T00:00:00`)
                return <a href="/calendar" className="today-event" key={item.id}><time>{allDay ? 'Весь день' : new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(start)}</time><i /><div><strong>{item.summary || 'Без названия'}</strong>{!allDay && <span>до {new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(end)}</span>}</div><ArrowUpRight size={18} /></a>
              })}
            </div>
          </article>

          <article className="workspace-card notes-card">
            <div className="widget-heading">
              <button className="notes-open" type="button" onClick={openNotes}><span className="widget-icon mint"><NotebookPen size={21} /></span><span><small className="eyebrow">Личное</small><strong>Заметки</strong></span></button>
              <button className="item-count" type="button" onClick={openNotes} aria-label="Открыть сохранённые заметки">{notes.length}</button>
            </div>
            <form className="note-editor" onSubmit={addNote}>
              <textarea value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Запиши мысль, список покупок или важную информацию…" />
              <button type="submit"><Plus size={18} /> Сохранить заметку</button>
            </form>
            {notesError && <p className="notes-error">{notesError}</p>}
            <button className="browse-notes" type="button" onClick={openNotes}><span>{notesLoading ? 'Загружаю заметки…' : notes.length ? `Открыть сохранённые · ${notes.length}` : 'Сохранённых заметок пока нет'}</span><ArrowUpRight size={18} /></button>
          </article>

            <a className="service-card available mail-card" href="https://mail.kirzhq.ru">
              <span className="service-icon coral"><Mail size={26} /></span>
              <div className="card-copy"><h3>Почта</h3><p>Читать и отправлять письма с личного домена через Mail.ru.</p></div>
              <span className="card-action">Открыть почту <ArrowUpRight size={18} /></span>
            </a>
          </div>
        </section>
      </main>

      {notesOpen && <div className="notes-modal" onMouseDown={(event) => event.target === event.currentTarget && setNotesOpen(false)}>
        <section className="notes-browser" role="dialog" aria-modal="true" aria-label="Сохранённые заметки">
          <aside>
            <header><div><small>Личное</small><h2>Заметки</h2></div><span>{notes.length}</span></header>
            <div className="notes-list">{notes.length ? notes.map((note) => <button type="button" className={selectedNote?.id === note.id ? 'active' : ''} key={note.id} onClick={() => selectNote(note.id)}><strong>{note.text.split('\n')[0] || 'Без названия'}</strong><p>{note.text.replace(/\s+/g, ' ')}</p><time>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(note.createdAt))}</time></button>) : <p className="notes-empty">Заметок пока нет</p>}</div>
          </aside>
          <article className="note-reader">
            <header><time>{selectedNote ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedNote.createdAt)) : ''}</time><div>{selectedNote && !editingNote && <button type="button" onClick={() => startEditingNote(selectedNote)} aria-label="Редактировать заметку"><Pencil size={18} /></button>}{selectedNote && <button type="button" className="delete" onClick={() => void deleteNote(selectedNote.id)} aria-label="Удалить заметку"><Trash2 size={19} /></button>}<button type="button" onClick={() => setNotesOpen(false)} aria-label="Закрыть"><X size={21} /></button></div></header>
            {selectedNote ? editingNote ? <div className="note-edit"><textarea value={editingNoteText} onChange={(event) => setEditingNoteText(event.target.value)} autoFocus /><footer><button type="button" onClick={() => setEditingNote(false)}>Отмена</button><button type="button" className="save" onClick={() => void saveEditedNote()}>Сохранить</button></footer></div> : <div className="note-content">{selectedNote.text}</div> : <div className="note-placeholder"><NotebookPen size={38} /><p>Выбери заметку слева</p></div>}
          </article>
        </section>
      </div>}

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
