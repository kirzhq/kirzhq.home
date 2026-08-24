import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, Moon, Plus, RefreshCw, Sun, Trash2, Unplug, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

type Theme = 'light' | 'dark'
type View = 'month' | 'week' | 'agenda'
type Status = { configured: boolean; connected: boolean }
type GoogleEvent = {
  id: string
  summary?: string
  description?: string
  start: { date?: string; dateTime?: string }
  end: { date?: string; dateTime?: string }
}

const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function key(date: Date) {
  const year = date.getFullYear()
  return `${year}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function startOfWeek(date: Date) {
  const result = new Date(date)
  result.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  result.setHours(0, 0, 0, 0)
  return result
}
function csrf() {
  const value = document.cookie.split('; ').find((item) => item.startsWith('XSRF-TOKEN='))?.split('=').slice(1).join('=')
  return value ? decodeURIComponent(value) : ''
}
function eventDate(event: GoogleEvent) {
  return new Date(event.start.dateTime ?? `${event.start.date}T00:00:00`)
}

export default function CalendarPage({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [view, setView] = useState<View>(() => (localStorage.getItem('calendar-view') as View) || 'month')
  const [cursor, setCursor] = useState(() => new Date())
  const [status, setStatus] = useState<Status | null>(null)
  const [events, setEvents] = useState<GoogleEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ summary: '', date: key(new Date()), startTime: '10:00', endTime: '11:00', description: '' })

  const range = useMemo(() => {
    if (view === 'week') {
      const start = startOfWeek(cursor)
      const end = new Date(start); end.setDate(end.getDate() + 7)
      return { start, end }
    }
    if (view === 'month') {
      const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
      const start = startOfWeek(first)
      const end = new Date(start); end.setDate(end.getDate() + 42)
      return { start, end }
    }
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
    return { start, end }
  }, [cursor, view])

  useEffect(() => {
    localStorage.setItem('calendar-view', view)
  }, [view])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.body.classList.add('calendar-workspace-open')
    return () => {
      document.body.style.overflow = previousOverflow
      document.body.classList.remove('calendar-workspace-open')
    }
  }, [])

  useEffect(() => {
    fetch('/api/calendar/status').then((response) => response.json()).then(setStatus)
      .catch(() => setError('Не удалось проверить подключение Google Calendar'))
  }, [])

  useEffect(() => {
    if (!status?.connected) return
    void loadEvents()
  }, [status?.connected, range.start.getTime(), range.end.getTime()])

  async function loadEvents() {
    setLoading(true)
    try {
      const query = new URLSearchParams({ timeMin: range.start.toISOString(), timeMax: range.end.toISOString() })
      const response = await fetch(`/api/calendar/events?${query}`)
      if (response.status === 409) {
        setStatus((current) => current ? { ...current, connected: false } : current)
        throw new Error('reconnect')
      }
      if (!response.ok) throw new Error('load')
      const body = await response.json()
      setEvents(body.items ?? [])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error && requestError.message === 'reconnect'
        ? 'Срок подключения Google истёк. Подключите календарь заново.'
        : 'Не удалось загрузить события Google Calendar')
    } finally {
      setLoading(false)
    }
  }

  async function saveEvent(event: React.FormEvent) {
    event.preventDefault()
    const start = new Date(`${form.date}T${form.startTime}:00`)
    const end = new Date(`${form.date}T${form.endTime}:00`)
    if (end <= start) return setError('Время окончания должно быть позже начала')
    try {
      const response = await fetch(editingId ? `/api/calendar/events/${encodeURIComponent(editingId)}` : '/api/calendar/events', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf() },
        body: JSON.stringify({
          summary: form.summary.trim(),
          description: form.description.trim(),
          start: { dateTime: start.toISOString(), timeZone: 'Europe/Moscow' },
          end: { dateTime: end.toISOString(), timeZone: 'Europe/Moscow' },
        }),
      })
      if (!response.ok) throw new Error()
      setEditorOpen(false)
      setEditingId(null)
      setForm((current) => ({ ...current, summary: '', description: '' }))
      await loadEvents()
    } catch {
      setError('Не удалось создать событие')
    }
  }

  function editEvent(event: GoogleEvent) {
    const start = eventDate(event)
    const end = new Date(event.end.dateTime ?? `${event.end.date}T23:59:00`)
    setEditingId(event.id)
    setForm({
      summary: event.summary ?? '',
      description: event.description ?? '',
      date: key(start),
      startTime: event.start.dateTime ? `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}` : '09:00',
      endTime: event.end.dateTime ? `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}` : '10:00',
    })
    setEditorOpen(true)
  }

  async function deleteEvent(id: string) {
    if (!window.confirm('Удалить событие из Google Calendar?')) return
    const response = await fetch(`/api/calendar/events/${encodeURIComponent(id)}`, {
      method: 'DELETE', headers: { 'X-XSRF-TOKEN': csrf() },
    })
    if (response.ok) setEvents((current) => current.filter((event) => event.id !== id))
    else setError('Не удалось удалить событие')
  }

  async function disconnectGoogle() {
    if (!window.confirm('Отключить Google Calendar? События в Google не удалятся.')) return
    const response = await fetch('/api/calendar/google/disconnect', {
      method: 'POST', headers: { 'X-XSRF-TOKEN': csrf() },
    })
    if (!response.ok) return setError('Не удалось отключить Google Calendar')
    setEvents([])
    setStatus((current) => current ? { ...current, connected: false } : current)
    setError('')
  }

  function createEventAt(date: string, startTime = '10:00', endTime = '11:00') {
    setEditingId(null)
    setForm((current) => ({ ...current, date, startTime, endTime, summary: '', description: '' }))
    setEditorOpen(true)
  }

  function move(amount: number) {
    const next = new Date(cursor)
    if (view === 'week') next.setDate(next.getDate() + amount * 7)
    else next.setMonth(next.getMonth() + amount)
    setCursor(next)
  }

  const title = view === 'week'
    ? `${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(range.start)} — ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(range.end.getTime() - 1))}`
    : new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(cursor)

  return <div className="calendar-page">
    <header className="calendar-topbar">
      <div className="calendar-brand">
        <a href="/" className="calendar-back" aria-label="Вернуться домой"><ArrowLeft size={19} /></a>
        <div><span><CalendarDays size={22} /></span><div><h1>Календарь</h1></div></div>
      </div>
      <div className="calendar-header-navigation date-navigation">
        <button onClick={() => setCursor(new Date())}>Сегодня</button>
        <button onClick={() => move(-1)} aria-label="Назад"><ChevronLeft size={19} /></button>
        <button onClick={() => move(1)} aria-label="Вперёд"><ArrowRight size={19} /></button>
        <h2>{title}</h2>
      </div>
      <div className="calendar-page-actions">
        <div className="calendar-view-switch">
          {([['month', 'Месяц'], ['week', 'Неделя'], ['agenda', 'Расписание']] as const).map(([value, label]) =>
            <button className={view === value ? 'active' : ''} onClick={() => setView(value)} key={value}>{label}</button>)}
        </div>
        <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Сменить тему">
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
      </div>
    </header>

    <div className="calendar-layout">
      <aside className="calendar-sidebar">
        {status?.connected && <button className="calendar-create" onClick={() => createEventAt(key(cursor))}><Plus size={21} /> Создать</button>}
        <MiniCalendar cursor={cursor} selected={cursor} onSelect={setCursor} />
        <div className="calendar-source">
          <p>Мой календарь</p>
          <span><i /> Google Calendar</span>
        </div>
        {status?.connected && <button className="calendar-disconnect" onClick={() => void disconnectGoogle()}><Unplug size={15} /> Отключить Google</button>}
      </aside>

      <main className="calendar-main">

      {!status?.connected && <section className="google-connect-card">
        <div className="google-mark">G</div>
        <div><p className="eyebrow">Синхронизация</p><h2>Подключить Google Calendar</h2>
          <p>{status?.configured
            ? 'События появятся здесь и будут синхронизироваться с Google в обе стороны.'
            : 'Интеграция готова. Осталось добавить OAuth Client ID и Client Secret на сервер.'}</p></div>
        {status?.configured
          ? <a href="/api/calendar/google/connect">{error.includes('истёк') ? 'Подключить заново' : 'Подключить Google'}</a>
          : <span className="google-waiting">Нужны ключи Google</span>}
      </section>}

      {error && <div className="calendar-error">{error}<button onClick={() => setError('')}><X size={16} /></button></div>}
      {status?.connected && <>
        {loading && <div className="calendar-loading"><RefreshCw size={18} /> Обновляю события…</div>}
        {view === 'month' && <MonthView cursor={cursor} events={events} onCreate={(date) => createEventAt(date)} onEdit={editEvent} />}
        {view === 'week' && <WeekView start={range.start} events={events} onCreate={createEventAt} onEdit={editEvent} onDelete={deleteEvent} />}
        {view === 'agenda' && <AgendaView events={events} onEdit={editEvent} onDelete={deleteEvent} />}
      </>}
      </main>
    </div>

    {editorOpen && <div className="calendar-modal" onMouseDown={(event) => event.target === event.currentTarget && setEditorOpen(false)}>
      <form className="event-editor" onSubmit={saveEvent}>
        <button type="button" className="event-close" onClick={() => setEditorOpen(false)}><X size={20} /></button>
        <p className="eyebrow">{editingId ? 'Редактирование' : 'Новое событие'}</p><h2>{editingId ? 'Изменить событие' : 'Добавить в календарь'}</h2>
        <label>Название<input required maxLength={250} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} /></label>
        <label>Дата<input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
        <div className="event-time-row"><label>Начало<input required type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} /></label>
          <label>Окончание<input required type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} /></label></div>
        <label>Описание<textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <button className="calendar-primary">{editingId ? 'Сохранить изменения' : 'Создать событие'}</button>
      </form>
    </div>}
  </div>
}

function MiniCalendar({ cursor, selected, onSelect }: { cursor: Date; selected: Date; onSelect: (date: Date) => void }) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(first); start.setDate(first.getDate() - offset)
  const days = Array.from({ length: 42 }, (_, index) => { const day = new Date(start); day.setDate(start.getDate() + index); return day })
  return <section className="mini-calendar">
    <h3>{new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(cursor)}</h3>
    <div className="mini-calendar-grid">
      {weekDays.map((day) => <span key={day}>{day.slice(0, 1)}</span>)}
      {days.map((day) => <button key={key(day)} className={`${day.getMonth() !== cursor.getMonth() ? 'outside' : ''} ${key(day) === key(new Date()) ? 'today' : ''} ${key(day) === key(selected) ? 'selected' : ''}`} onClick={() => onSelect(day)}>{day.getDate()}</button>)}
    </div>
  </section>
}

function MonthView({ cursor, events, onCreate, onEdit }: {
  cursor: Date
  events: GoogleEvent[]
  onCreate: (date: string) => void
  onEdit: (event: GoogleEvent) => void
}) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const gridStart = new Date(first); gridStart.setDate(first.getDate() - offset)
  const days = Array.from({ length: 42 }, (_, index) => { const day = new Date(gridStart); day.setDate(day.getDate() + index); return day })
  return <section className="full-month-calendar">
    {weekDays.map((day) => <span className="full-weekday" key={day}>{day}</span>)}
    {days.map((day) => {
      const items = events.filter((event) => key(eventDate(event)) === key(day))
      return <div key={key(day)} className={`month-day ${day.getMonth() !== cursor.getMonth() ? 'outside' : ''} ${key(day) === key(new Date()) ? 'today' : ''}`}
        onClick={() => onCreate(key(day))}>
        <button className="month-day-number" onClick={(click) => { click.stopPropagation(); onCreate(key(day)) }} aria-label={`Добавить событие ${day.getDate()} числа`}>{day.getDate()}</button>
        <div className="month-events">{items.slice(0, 4).map((event) => <button className="month-event" key={event.id}
          onClick={(click) => { click.stopPropagation(); onEdit(event) }}>
          <i />
          <time>{event.start.dateTime ? new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(eventDate(event)) : 'Весь день'}</time>
          <em>{event.summary || 'Без названия'}</em>
        </button>)}
          {items.length > 4 && <small>Ещё {items.length - 4}</small>}</div>
      </div>
    })}
  </section>
}

function WeekView({ start, events, onCreate, onEdit, onDelete }: {
  start: Date
  events: GoogleEvent[]
  onCreate: (date: string, startTime: string, endTime: string) => void
  onEdit: (event: GoogleEvent) => void
  onDelete: (id: string) => void
}) {
  const days = Array.from({ length: 7 }, (_, index) => { const day = new Date(start); day.setDate(day.getDate() + index); return day })
  const hours = Array.from({ length: 24 }, (_, hour) => hour)
  const now = new Date()
  function createAt(event: React.MouseEvent<HTMLDivElement>, day: Date) {
    if ((event.target as HTMLElement).closest('article')) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const rawMinutes = (event.clientY - bounds.top) / .8
    const startMinutes = Math.min(23 * 60 + 30, Math.max(0, Math.floor(rawMinutes / 30) * 30))
    const endMinutes = Math.min(24 * 60 - 1, startMinutes + 60)
    const formatTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    onCreate(key(day), formatTime(startMinutes), formatTime(endMinutes))
  }
  return <section className="week-calendar">
    <div className="week-corner">MSK</div>
    {days.map((day) => <header key={`head-${key(day)}`} className={key(day) === key(now) ? 'current-day' : ''}>
      <span>{weekDays[(day.getDay() + 6) % 7]}</span><b>{day.getDate()}</b>
    </header>)}
    <div className="week-time-axis">{hours.map((hour) => <span key={hour} style={{ top: `${hour * 48}px` }}>{String(hour).padStart(2, '0')}:00</span>)}</div>
    {days.map((day) => <div className="week-day-column" key={key(day)} onClick={(event) => createAt(event, day)}>
      {hours.map((hour) => <i className="week-hour-line" style={{ top: `${hour * 48}px` }} key={hour} />)}
      {key(day) === key(now) && <div className="current-time-line" style={{ top: `${(now.getHours() * 60 + now.getMinutes()) * .8}px` }}><i /></div>}
      {events.filter((event) => key(eventDate(event)) === key(day)).map((event) => {
        const eventStart = eventDate(event)
        const eventEnd = new Date(event.end.dateTime ?? event.start.dateTime ?? `${event.end.date}T01:00:00`)
        const startMinute = event.start.dateTime ? eventStart.getHours() * 60 + eventStart.getMinutes() : 0
        const duration = event.start.dateTime ? Math.max(30, (eventEnd.getTime() - eventStart.getTime()) / 60000) : 60
        return <article key={event.id} style={{ top: `${startMinute * .8}px`, height: `${duration * .8}px` }} onClick={(click) => { click.stopPropagation(); onEdit(event) }}>
          <time>{event.start.dateTime ? new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(eventStart) : 'Весь день'}</time>
          <strong>{event.summary || 'Без названия'}</strong>
          <button onClick={(click) => { click.stopPropagation(); void onDelete(event.id) }}><Trash2 size={14} /></button>
        </article>
      })}
    </div>)}
  </section>
}

function AgendaView({ events, onEdit, onDelete }: { events: GoogleEvent[]; onEdit: (event: GoogleEvent) => void; onDelete: (id: string) => void }) {
  return <section className="agenda-calendar">{events.length ? events.map((event) => <article key={event.id} onClick={() => onEdit(event)}><div className="agenda-date"><b>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric' }).format(eventDate(event))}</b><span>{new Intl.DateTimeFormat('ru-RU', { month: 'short', weekday: 'short' }).format(eventDate(event))}</span></div><i /><div><time>{event.start.dateTime ? new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(eventDate(event)) : 'Весь день'}</time><h3>{event.summary || 'Без названия'}</h3><p>{event.description}</p></div><button onClick={(click) => { click.stopPropagation(); void onDelete(event.id) }}><Trash2 size={16} /></button></article>) : <div className="agenda-empty">В этом периоде событий нет</div>}</section>
}
