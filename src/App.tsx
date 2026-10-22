import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Download,
  Folder,
  FolderPlus,
  FilePlus2,
  GraduationCap,
  Hash,
  History,
  KeyRound,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Network,
  Moon,
  NotebookPen,
  Plus,
  Pencil,
  ShieldCheck,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import CalendarPage from './CalendarPage'
const NoteEditor = lazy(() => import('./NoteEditor'))
const NoteGraph = lazy(() => import('./NoteGraph'))

type Theme = 'light' | 'dark'
type CalendarEvent = { id: string; summary?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string } }
type Note = { id: number; text: string; createdAt: string; folderId: number | null }
type NoteFolder = { id: number; name: string }
type NoteRevision = { id: number; noteId: number; text: string; createdAt: string }
type FolderDialog = { mode: 'create' | 'rename' | 'delete'; folder?: NoteFolder } | null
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

function noteTitle(text: string) {
  return text.split('\n').map((line) => line.trim()).find(Boolean)?.replace(/^#{1,6}\s+/, '').replace(/[*_`]/g, '') || 'Без названия'
}

function markdown(text: string) {
  const linked = text.replace(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => `[${label || target}](note://${encodeURIComponent(target.trim())})`)
  return { __html: DOMPurify.sanitize(marked.parse(linked, { async: false }) as string) }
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
  const [folders, setFolders] = useState<NoteFolder[]>([])
  const [activeFolderId, setActiveFolderId] = useState<number | null | 'all'>('all')
  const [notesFullscreen, setNotesFullscreen] = useState(false)
  const [folderMenuId, setFolderMenuId] = useState<number | null>(null)
  const [noteTabs, setNoteTabs] = useState<number[]>([])
  const [notesSearch, setNotesSearch] = useState('')
  const [graphOpen, setGraphOpen] = useState(false)
  const [localGraph, setLocalGraph] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [revisions, setRevisions] = useState<NoteRevision[]>([])
  const [commandOpen, setCommandOpen] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [propertiesOpen, setPropertiesOpen] = useState(false)
  const [folderDialog, setFolderDialog] = useState<FolderDialog>(null)
  const [folderNameDraft, setFolderNameDraft] = useState('')
  const [tagDraft, setTagDraft] = useState('')
  const [sidebarWidth, setSidebarWidth] = useState(() => Number(localStorage.getItem('notes-sidebar-width')) || 210)
  const [indexWidth, setIndexWidth] = useState(() => Number(localStorage.getItem('notes-index-width')) || 300)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('home-theme', theme)
  }, [theme])
  useEffect(() => { localStorage.setItem('notes-sidebar-width', String(sidebarWidth)) }, [sidebarWidth])
  useEffect(() => { localStorage.setItem('notes-index-width', String(indexWidth)) }, [indexWidth])
  useEffect(() => {
    if (!notesOpen) return
    const previousOverflow = document.body.style.overflow
    const previousPaddingRight = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`
    document.body.classList.add('notes-workspace-open')
    return () => {
      document.body.style.overflow = previousOverflow
      document.body.style.paddingRight = previousPaddingRight
      document.body.classList.remove('notes-workspace-open')
    }
  }, [notesOpen])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => { fetch('/api/notes/folders').then((response) => response.ok ? response.json() : []).then((items) => setFolders(items as NoteFolder[])).catch(() => {}) }, [])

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
  const tags = [...new Set(notes.flatMap((note) => [...note.text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map((match) => match[1])))].sort((a, b) => a.localeCompare(b, 'ru'))
  const visibleNotes = (activeFolderId === 'all' ? notes : notes.filter((note) => note.folderId === activeFolderId)).filter((note) => note.text.toLocaleLowerCase('ru').includes(notesSearch.toLocaleLowerCase('ru')) && (!activeTag || new RegExp(`(?:^|\\s)#${activeTag}(?:\\s|$)`, 'u').test(note.text)))
  const backlinks = selectedNote ? notes.filter((note) => [...note.text.matchAll(/\[\[([^\]|#]+)/g)].some((match) => match[1].trim().toLocaleLowerCase('ru') === noteTitle(selectedNote.text).toLocaleLowerCase('ru'))) : []
  const selectedTags = selectedNote ? [...selectedNote.text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map((match) => match[1]) : []
  const outgoingLinks = selectedNote ? [...selectedNote.text.matchAll(/\[\[([^\]|#]+)/g)].map((match) => match[1].trim()) : []

  function openNotes() {
    setSelectedNoteId((current) => current ?? notes[0]?.id ?? null)
    setNotesOpen(true)
  }
  function startPanelResize(panel: 'sidebar' | 'index', event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    const origin = event.clientX
    const initial = panel === 'sidebar' ? sidebarWidth : indexWidth
    const move = (moveEvent: PointerEvent) => {
      const next = initial + moveEvent.clientX - origin
      if (panel === 'sidebar') setSidebarWidth(Math.min(330, Math.max(170, next)))
      else setIndexWidth(Math.min(480, Math.max(230, next)))
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      document.body.classList.remove('resizing-panels')
    }
    document.body.classList.add('resizing-panels')
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
  }
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setCommandOpen((current) => !current) }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n' && notesOpen) { event.preventDefault(); void createWorkspaceNote() }
      if (event.key === 'Escape') { setCommandOpen(false); setHistoryOpen(false) }
    }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [notesOpen, activeFolderId])

  function selectNote(id: number) { setSelectedNoteId(id); setEditingNote(false); setGraphOpen(false); setNoteTabs((current) => current.includes(id) ? current : [...current, id]) }
  function startEditingNote(note: Note) { setEditingNoteText(note.text); setEditingNote(true) }
  function openFolderDialog(mode: 'create' | 'rename' | 'delete', folder?: NoteFolder) {
    setFolderMenuId(null)
    setFolderNameDraft(mode === 'rename' && folder ? folder.name : '')
    setFolderDialog({ mode, folder })
  }
  async function createFolder(name: string) {
    name = name.trim()
    if (!name) return
    const response = await fetch('/api/notes/folders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ name }) })
    if (!response.ok) return setNotesError('Не удалось создать папку')
    const folder = await response.json() as NoteFolder
    setFolders((current) => [...current, folder]); setActiveFolderId(folder.id); setFolderDialog(null)
  }
  async function renameFolder(folder: NoteFolder, name: string) {
    name = name.trim()
    if (!name || name === folder.name) return setFolderDialog(null)
    const response = await fetch(`/api/notes/folders/${folder.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ name }) })
    if (!response.ok) return setNotesError('Не удалось переименовать папку')
    const updated = await response.json() as NoteFolder
    setFolders((current) => current.map((item) => item.id === updated.id ? updated : item)); setFolderDialog(null)
  }
  async function deleteFolder(folder: NoteFolder) {
    const response = await fetch(`/api/notes/folders/${folder.id}`, { method: 'DELETE', headers: { 'X-XSRF-TOKEN': csrfToken() } })
    if (!response.ok) return setNotesError('Не удалось удалить папку')
    setFolders((current) => current.filter((item) => item.id !== folder.id))
    setNotes((current) => current.map((note) => note.folderId === folder.id ? { ...note, folderId: null } : note))
    setActiveFolderId('all'); setFolderDialog(null)
  }
  async function moveNote(folderId: string) {
    if (!selectedNote) return
    const targetFolderId = folderId ? Number(folderId) : null
    const response = await fetch(`/api/notes/${selectedNote.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ text: selectedNote.text, folderId: targetFolderId }) })
    if (!response.ok) return setNotesError('Не удалось переместить заметку')
    const updated = await response.json() as Note
    setNotes((current) => current.map((note) => note.id === updated.id ? updated : note))
  }
  async function createWorkspaceNote() {
    const text = '# Новая заметка\n\n'
    const response = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ text, folderId: typeof activeFolderId === 'number' ? activeFolderId : null }) })
    if (!response.ok) return setNotesError('Не удалось создать заметку')
    const created = await response.json() as Note
    setNotes((current) => [created, ...current]); selectNote(created.id); setEditingNoteText(created.text); setEditingNote(true)
  }
  async function openHistory() {
    if (!selectedNote) return
    const response = await fetch(`/api/notes/${selectedNote.id}/revisions`)
    if (!response.ok) return setNotesError('Не удалось загрузить историю')
    setRevisions(await response.json() as NoteRevision[]); setHistoryOpen(true)
  }
  async function restoreRevision(revision: NoteRevision) {
    setEditingNoteText(revision.text); await saveEditedNote(revision.text); setHistoryOpen(false)
  }
  function exportSelectedNote() {
    if (!selectedNote) return
    const blob = new Blob([selectedNote.text], { type: 'text/markdown;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${noteTitle(selectedNote.text).replace(/[\\/:*?"<>|]/g, '-').trim() || 'Заметка'}.md`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  async function addNoteTag() {
    if (!selectedNote) return
    const raw = tagDraft.trim().replace(/^#/, '').replace(/\s+/g, '-')
    if (!raw || selectedTags.includes(raw)) return
    await saveEditedNote(`${selectedNote.text.trimEnd()}\n\n#${raw}`)
    setTagDraft('')
  }
  function closeTab(id: number) {
    setNoteTabs((current) => current.filter((item) => item !== id))
    if (selectedNoteId === id) setSelectedNoteId(noteTabs.filter((item) => item !== id).at(-1) ?? null)
  }
  async function saveEditedNote(source = editingNoteText, keepEditing = false) {
    if (!selectedNote || !source.trim()) return
    try {
      const response = await fetch(`/api/notes/${selectedNote.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify({ text: source, folderId: selectedNote.folderId }) })
      if (!response.ok) throw new Error()
      const updated = await response.json() as Note
      setNotes((current) => current.map((note) => note.id === updated.id ? updated : note))
      if (!keepEditing) setEditingNote(false); setNotesError('')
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
        body: JSON.stringify({ text, folderId: typeof activeFolderId === 'number' ? activeFolderId : null }),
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

            <a className="service-card available learn-card" href="/learn/">
              <span className="service-icon amber"><GraduationCap size={26} /></span>
              <div className="card-copy"><h3>Учёба</h3><p>Карта изучения Java до backend-стажировки и мой прогресс</p></div>
              <span className="card-action">Открыть карту <ArrowUpRight size={18} /></span>
            </a>
          </div>
        </section>
      </main>

      {notesOpen && <div className={`notes-modal ${notesFullscreen ? 'fullscreen' : ''}`} onMouseDown={(event) => event.target === event.currentTarget && setNotesOpen(false)}>
        <section className="notes-browser" role="dialog" aria-modal="true" aria-label="Сохранённые заметки" style={{ '--notes-sidebar': `${sidebarWidth}px`, '--notes-index': `${indexWidth}px` } as CSSProperties}>
          <nav className="notes-sidebar">
            <header><span className="notes-app-icon"><NotebookPen size={20} /></span><strong>Заметки</strong></header>
            <div className="notes-tools"><button onClick={() => void createWorkspaceNote()} title="Новая заметка"><FilePlus2 size={18} /></button><button className={graphOpen ? 'active' : ''} onClick={() => setGraphOpen((current) => !current)} title="Граф"><Network size={18} /></button><button onClick={() => setCommandOpen(true)} title="Команды"><Search size={18} /></button><button onClick={() => void openHistory()} title="История"><History size={18} /></button><button className={propertiesOpen ? 'active' : ''} onClick={() => setPropertiesOpen((current) => !current)} title="Свойства"><SlidersHorizontal size={18} /></button></div>
            <small>Пространство</small>
            <div className="folder-list"><button className={activeFolderId === 'all' ? 'active' : ''} onClick={() => setActiveFolderId('all')}><Folder size={16} />Все заметки <span>{notes.length}</span></button>{folders.map((folder) => <div className={`folder-row ${activeFolderId === folder.id ? 'active' : ''}`} key={folder.id}><button onClick={() => setActiveFolderId(folder.id)}><Folder size={16} />{folder.name}<span>{notes.filter((note) => note.folderId === folder.id).length}</span></button><button className="folder-menu" onClick={() => setFolderMenuId((current) => current === folder.id ? null : folder.id)} aria-label={`Действия с папкой ${folder.name}`}><MoreHorizontal size={16} /></button>{folderMenuId === folder.id && <div className="folder-popover"><button onClick={() => openFolderDialog('rename', folder)}><Pencil size={14} />Переименовать</button><button className="danger" onClick={() => openFolderDialog('delete', folder)}><Trash2 size={14} />Удалить</button></div>}</div>)}</div>
            {tags.length > 0 && <><small className="tags-label">Теги</small><div className="tag-list">{tags.map((tag) => <button className={activeTag === tag ? 'active' : ''} key={tag} onClick={() => setActiveTag((current) => current === tag ? null : tag)}><Hash size={13} />{tag}</button>)}</div></>}
            <button className="new-folder" type="button" onClick={() => openFolderDialog('create')}><FolderPlus size={16} />Новая папка</button>
          </nav>
          <button className="panel-resizer sidebar-resizer" type="button" onPointerDown={(event) => startPanelResize('sidebar', event)} aria-label="Изменить ширину панели папок" />
          <aside className="notes-index">
            <header><div><small>{activeFolderId === 'all' ? 'Все страницы' : folders.find((folder) => folder.id === activeFolderId)?.name}</small><h2>{visibleNotes.length} заметок</h2></div><button type="button" onClick={() => setNotesOpen(false)} className="mobile-close"><X size={19} /></button></header>
            <label className="notes-search"><Search size={15} /><input value={notesSearch} onChange={(event) => setNotesSearch(event.target.value)} placeholder="Поиск" /></label>
            <div className="notes-list">{visibleNotes.length ? visibleNotes.map((note) => <button type="button" className={selectedNote?.id === note.id ? 'active' : ''} key={note.id} onClick={() => selectNote(note.id)}><strong>{noteTitle(note.text)}</strong><p>{note.text.replace(/[#*_`>|\[\]-]/g, '').replace(/\s+/g, ' ')}</p><time>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(note.createdAt))}</time></button>) : <p className="notes-empty">В этой папке пока пусто</p>}</div>
          </aside>
          <button className="panel-resizer index-resizer" type="button" onPointerDown={(event) => startPanelResize('index', event)} aria-label="Изменить ширину списка заметок" />
          <article className="note-reader">
            <div className="note-tabs">{noteTabs.map((id) => { const note = notes.find((item) => item.id === id); return note && <button className={selectedNoteId === id ? 'active' : ''} key={id} onClick={() => selectNote(id)}><span>{noteTitle(note.text)}</span><i onClick={(event) => { event.stopPropagation(); closeTab(id) }}><X size={13} /></i></button> })}<button className="tab-add" onClick={() => void createWorkspaceNote()}><Plus size={16} /></button></div>
            <header><div className="note-meta"><strong>{selectedNote ? noteTitle(selectedNote.text) : 'Заметка'}</strong><time>{selectedNote ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(selectedNote.createdAt)) : ''}</time></div><div>{selectedNote && <select className="note-folder-select" value={selectedNote.folderId ?? ''} onChange={(event) => void moveNote(event.target.value)}><option value="">Без папки</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select>}{selectedNote && <button type="button" onClick={exportSelectedNote} title="Скачать Markdown"><Download size={19} /></button>}{selectedNote && <button type="button" className="delete" onClick={() => void deleteNote(selectedNote.id)}><Trash2 size={19} /></button>}<button type="button" onClick={() => setNotesFullscreen((current) => !current)}>{notesFullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}</button><button type="button" onClick={() => setNotesOpen(false)}><X size={21} /></button></div></header>
            {graphOpen ? <><div className="graph-switch"><button className={!localGraph ? "active" : ""} onClick={() => setLocalGraph(false)}>Общий граф</button><button className={localGraph ? "active" : ""} onClick={() => setLocalGraph(true)}>Локальный</button></div><Suspense fallback={<div className="note-placeholder">Строю граф…</div>}><NoteGraph notes={notes} activeId={selectedNoteId} onOpen={selectNote} local={localGraph} /></Suspense></> : selectedNote ? editingNote ? <Suspense fallback={<div className="note-placeholder">Открываю редактор…</div>}><NoteEditor key={selectedNote.id} value={editingNoteText} onChange={setEditingNoteText} onCancel={() => setEditingNote(false)} onSave={(value) => void saveEditedNote(value)} onAutosave={(value) => void saveEditedNote(value, true)} /></Suspense> : <><div className="note-content markdown-preview editable-document" onClick={(event) => { const link = (event.target as HTMLElement).closest('a'); if (link?.getAttribute('href')?.startsWith('note://')) { event.preventDefault(); const target = decodeURIComponent(link.getAttribute('href')!.slice(7)); const note = notes.find((item) => noteTitle(item.text).toLocaleLowerCase('ru') === target.toLocaleLowerCase('ru')); if (note) selectNote(note.id); return } startEditingNote(selectedNote) }} dangerouslySetInnerHTML={markdown(selectedNote.text)} />{backlinks.length > 0 && <aside className="backlinks"><strong>Обратные ссылки</strong>{backlinks.map((note) => <button key={note.id} onClick={() => selectNote(note.id)}><Network size={14} />{noteTitle(note.text)}</button>)}</aside>}</> : <div className="note-placeholder"><NotebookPen size={38} /><p>Выбери заметку слева</p></div>}
          </article>
          {propertiesOpen && selectedNote && <aside className="note-properties">
            <header><div><small>Свойства</small><strong>{noteTitle(selectedNote.text)}</strong></div><button onClick={() => setPropertiesOpen(false)}><X size={17} /></button></header>
            <dl><div><dt>Папка</dt><dd>{folders.find((folder) => folder.id === selectedNote.folderId)?.name || 'Без папки'}</dd></div><div><dt>Слов</dt><dd>{selectedNote.text.trim().split(/\s+/).filter(Boolean).length}</dd></div><div><dt>Исходящих ссылок</dt><dd>{outgoingLinks.length}</dd></div><div><dt>Обратных ссылок</dt><dd>{backlinks.length}</dd></div></dl>
            <section><div className="property-title"><span>Теги</span></div><form className="property-tag-form" onSubmit={(event) => { event.preventDefault(); void addNoteTag() }}><input value={tagDraft} onChange={(event) => setTagDraft(event.target.value)} placeholder="Новый тег" /><button aria-label="Добавить тег"><Plus size={15} /></button></form><div className="property-tags">{selectedTags.length ? selectedTags.map((tag) => <button key={tag} onClick={() => setActiveTag(tag)}>#{tag}</button>) : <small>Тегов пока нет</small>}</div></section>
            {outgoingLinks.length > 0 && <section><div className="property-title"><span>Связанные заметки</span></div><div className="property-links">{outgoingLinks.map((title) => <button key={title} onClick={() => { const note = notes.find((item) => noteTitle(item.text).toLocaleLowerCase('ru') === title.toLocaleLowerCase('ru')); if (note) selectNote(note.id) }}><Network size={13} />{title}</button>)}</div></section>}
          </aside>}
        </section>
        {historyOpen && <aside className="revision-panel"><header><div><small>История изменений</small><strong>{selectedNote && noteTitle(selectedNote.text)}</strong></div><button onClick={() => setHistoryOpen(false)}><X size={18} /></button></header>{revisions.length ? revisions.map((revision) => <button key={revision.id} onClick={() => void restoreRevision(revision)}><time>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(revision.createdAt))}</time><span>{revision.text.replace(/\s+/g, ' ').slice(0, 90)}</span></button>) : <p>Предыдущих версий пока нет</p>}</aside>}
        {commandOpen && <div className="command-overlay" onMouseDown={(event) => event.target === event.currentTarget && setCommandOpen(false)}><section className="command-palette"><label><Search size={18} /><input autoFocus placeholder="Найти заметку или команду…" value={notesSearch} onChange={(event) => setNotesSearch(event.target.value)} /></label><button onClick={() => { void createWorkspaceNote(); setCommandOpen(false) }}><FilePlus2 size={17} /><span>Создать заметку</span><kbd>⌘ N</kbd></button><button onClick={() => { setGraphOpen(true); setCommandOpen(false) }}><Network size={17} /><span>Открыть граф</span></button><button onClick={() => { void openHistory(); setCommandOpen(false) }}><History size={17} /><span>История заметки</span></button>{visibleNotes.slice(0, 8).map((note) => <button key={note.id} onClick={() => { selectNote(note.id); setCommandOpen(false) }}><NotebookPen size={17} /><span>{noteTitle(note.text)}</span></button>)}</section></div>}
        {folderDialog && <div className="note-dialog-overlay" onMouseDown={(event) => event.target === event.currentTarget && setFolderDialog(null)}><section className="note-dialog" role="dialog" aria-modal="true" aria-label={folderDialog.mode === 'delete' ? 'Удаление папки' : 'Название папки'}>
          <header><span className={folderDialog.mode === 'delete' ? 'danger' : ''}>{folderDialog.mode === 'create' ? <FolderPlus size={20} /> : folderDialog.mode === 'rename' ? <Pencil size={20} /> : <Trash2 size={20} />}</span><div><h3>{folderDialog.mode === 'create' ? 'Новая папка' : folderDialog.mode === 'rename' ? 'Переименовать папку' : 'Удалить папку?'}</h3><p>{folderDialog.mode === 'delete' ? `Заметки из «${folderDialog.folder?.name}» останутся в разделе «Все заметки».` : 'Название можно изменить в любой момент.'}</p></div></header>
          {folderDialog.mode !== 'delete' && <input autoFocus value={folderNameDraft} onChange={(event) => setFolderNameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); folderDialog.mode === 'create' ? void createFolder(folderNameDraft) : folderDialog.folder && void renameFolder(folderDialog.folder, folderNameDraft) } }} placeholder="Название папки" />}
          <footer><button onClick={() => setFolderDialog(null)}>Отмена</button><button className={folderDialog.mode === 'delete' ? 'danger' : 'primary'} disabled={folderDialog.mode !== 'delete' && !folderNameDraft.trim()} onClick={() => folderDialog.mode === 'delete' && folderDialog.folder ? void deleteFolder(folderDialog.folder) : folderDialog.mode === 'create' ? void createFolder(folderNameDraft) : folderDialog.folder && void renameFolder(folderDialog.folder, folderNameDraft)}>{folderDialog.mode === 'delete' ? 'Удалить' : folderDialog.mode === 'create' ? 'Создать' : 'Сохранить'}</button></footer>
        </section></div>}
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
