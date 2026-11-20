import { ArrowUpRight, CalendarDays, ChevronRight, GraduationCap, Mail, NotebookPen, Plus, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react'

type CalendarEvent = { id: string; summary?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string } }
type Note = { id: number; text: string; createdAt: string; folderId: number | null }
type Stage = { k: string; n: string; title: string; dur: string }
type Topic = [id: string, title: string, tag: string, deps: string, desc: string, check: string]
type FinanceSummary = { month: string; expenses: number; income: number; operations: number }
type Learn = { stages: Stage[]; topics: Topic[]; progress: Record<string, string>; current: string | null }

const RANK: Record<string, number> = { seen: 1, hint: 2, self: 3 }
// маршрут, к которому относится текущая тема; параллельные этапы (алгоритмы) не считаются «следующим этапом»
const PARALLEL_STAGES = ['a']

function greeting(hour: number) {
  if (hour < 6) return 'Доброй ночи'
  if (hour < 12) return 'Доброе утро'
  if (hour < 18) return 'Добрый день'
  return 'Добрый вечер'
}
const hm = (date: Date) => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date)
const startOf = (event: CalendarEvent) => new Date(event.start.dateTime ?? `${event.start.date}T00:00:00`)
const endOf = (event: CalendarEvent) => new Date(event.end.dateTime ?? `${event.end.date}T00:00:00`)
const sameDay = (left: Date, right: Date) => left.toDateString() === right.toDateString()
function plural(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10, mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

// тип занятия из названия: «ПР - Физ-ра», «(Онлайн) Л - ВМ»
function kindOf(summary = '') {
  const match = summary.match(/(?:^|\)\s*)(ЛР|ПР|КР|Л)\s*-/)
  switch (match?.[1]) {
    case 'Л': return { label: 'Лекция', tone: 'cal' }
    case 'ПР': return { label: 'Практика', tone: 'fin' }
    case 'ЛР': return { label: 'Лабораторная', tone: 'learn' }
    case 'КР': return { label: 'Контрольная', tone: 'warn' }
    default: return { label: '', tone: 'accent' }
  }
}

const rub = (value: number | string) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(Number(value))
const MONTHS_IN = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре']
const MONTHS_OF = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const monthOf = (month: string) => MONTHS_OF[Number(month.slice(5, 7)) - 1] ?? 'месяц'
// доходы минус расходы за месяц, со знаком
const saldo = (summary: FinanceSummary) => { const value = Number(summary.income) - Number(summary.expenses); return `${value > 0 ? '+' : value < 0 ? '−' : ''}${rub(Math.abs(value))}` }
const monthIn = (month: string) => MONTHS_IN[Number(month.slice(5, 7)) - 1] ?? 'этом месяце'

function noteTitle(text: string) {
  return text.split('\n').map((line) => line.trim()).find(Boolean)?.replace(/^#{1,6}\s+/, '').replace(/[*_`]/g, '') || 'Без названия'
}

// последние ответы держим в памяти: при возврате на главную всё видно сразу, а свежие данные догружаются
const memo: { events?: CalendarEvent[]; learn?: Learn; finance?: FinanceSummary } = {}

export default function TodayPage({ now, notes, notesLoading, notesError, onAddNote }: {
  now: Date
  notes: Note[]
  notesLoading: boolean
  notesError: string
  onAddNote: (text: string) => Promise<boolean>
}) {
  const [events, setEvents] = useState<CalendarEvent[]>(() => memo.events ?? [])
  const [eventsState, setEventsState] = useState<'loading' | 'ready' | 'error'>(() => memo.events ? 'ready' : 'loading')
  const [learn, setLearn] = useState<Learn | null>(() => memo.learn ?? null)
  const [draft, setDraft] = useState('')
  const [finance, setFinance] = useState<FinanceSummary | null>(() => memo.finance ?? null)
  const dayKey = now.toDateString()

  useEffect(() => {
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 2)
    const query = new URLSearchParams({ timeMin: start.toISOString(), timeMax: end.toISOString() })
    fetch(`/api/calendar/events?${query}`)
      .then((response) => { if (!response.ok) throw new Error(); return response.json() as Promise<{ items?: CalendarEvent[] }> })
      .then((body) => { const items = (body.items ?? []).sort((a, b) => startOf(a).getTime() - startOf(b).getTime()); memo.events = items; setEvents(items); setEventsState('ready') })
      .catch(() => { if (!memo.events) setEventsState('error') })
  }, [dayKey])

  useEffect(() => {
    Promise.all([
      Promise.all(['/learn/roadmap-pm.json', '/learn/roadmap.json'].map((url) => fetch(url).then((response) => response.json() as Promise<{ stages: Stage[]; topics: Topic[] }>))),
      fetch('/api/learn').then((response) => { if (!response.ok) throw new Error(); return response.json() as Promise<{ progress: Record<string, string>; current: string | null }> }),
    ]).then(([[pm, java], state]) => {
      const roadmap = java.stages.some((stage) => stage.k === state.current?.[0]) ? java : pm
      memo.learn = { ...roadmap, ...state }; setLearn(memo.learn)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/finance/summary')
      .then((response) => { if (!response.ok) throw new Error(); return response.json() as Promise<FinanceSummary> })
      .then((summary) => { memo.finance = summary; setFinance(summary) })
      .catch(() => {})
  }, [dayKey])

  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1)
  const today = events.filter((event) => sameDay(startOf(event), now))
  const next = events.filter((event) => sameDay(startOf(event), tomorrow))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (text && await onAddNote(text)) setDraft('')
  }

  return <div className="td-wrap">
    <header className="td-head">
      <div>
        <p className="td-kicker">{new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</p>
        <h1>{greeting(now.getHours())}, Кирилл</h1>
      </div>
      <p className="td-clock"><b>{hm(now)}</b> Москва</p>
    </header>

    <div className="td-grid">
      <div className="td-col">
        <section className="td-panel" aria-labelledby="td-schedule">
          <div className="td-panel-head"><h2 id="td-schedule"><CalendarDays size={18} />Расписание</h2><a className="td-link" href="/calendar">Календарь <ChevronRight size={16} /></a></div>
          {eventsState === 'loading' && <p className="td-empty">Загружаю расписание…</p>}
          {eventsState === 'error' && <p className="td-empty error">Не удалось загрузить календарь. Проверьте подключение Google в <a href="/calendar">календаре</a>.</p>}
          {eventsState === 'ready' && <Agenda events={today} now={now} live />}
          {eventsState === 'ready' && <details className="td-tomorrow">
            <summary><span>Завтра, {new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(tomorrow)}</span><span>{next.length ? `${next.length} ${plural(next.length, 'событие', 'события', 'событий')} · с ${next[0].start.dateTime ? hm(startOf(next[0])) : 'весь день'}` : 'свободно'}</span></summary>
            <Agenda events={next} now={now} />
          </details>}
        </section>
        <div className="td-services">
          <a className="td-service" href="https://fin.kirzhq.ru" data-tone="fin"><span className="td-service-top"><Wallet size={18} />Финансы<ArrowUpRight size={15} /></span>{finance && finance.operations === 0 ? <span className="td-service-sub">В {monthIn(finance.month)} операций нет</span> : finance ? <>
            <span className="td-service-big">{saldo(finance)}</span>
            <span className="td-service-sub">сальдо за {monthOf(finance.month)} · +{rub(finance.income)} / −{rub(finance.expenses)}</span>
          </> : <span className="td-service-sub">Расходы, доходы, долги и автомобиль</span>}</a>
          <a className="td-service" href="https://mail.kirzhq.ru" data-tone="mail"><span className="td-service-top"><Mail size={18} />Почта<ArrowUpRight size={15} /></span><span className="td-service-sub">Письма на личном домене через Mail.ru</span></a>
        </div>
      </div>

      <div className="td-col">
        <LearnPanel learn={learn} />
        <section className="td-panel" aria-labelledby="td-notes">
          <div className="td-panel-head"><h2 id="td-notes"><NotebookPen size={18} />Заметки</h2><a className="td-link" href="/notes">Все {notes.length} <ChevronRight size={16} /></a></div>
          <form className="td-quick" onSubmit={submit}>
            <input id="td-quick-note" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Быстрая заметка…" aria-label="Быстрая заметка" autoComplete="off" />
            <button type="submit" aria-label="Сохранить заметку" disabled={!draft.trim()}><Plus size={18} /></button>
          </form>
          {notesError && <p className="td-empty error">{notesError}</p>}
          {notesLoading ? <p className="td-empty">Загружаю заметки…</p> : notes.length ? <ul className="td-recent">
            {notes.slice(0, 4).map((note) => <li key={note.id}><a href={`/notes?note=${note.id}`}><span>{noteTitle(note.text)}</span><time>{new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(note.createdAt))}</time></a></li>)}
          </ul> : <p className="td-empty">Заметок пока нет. Запишите первую в поле выше.</p>}
        </section>
      </div>
    </div>
  </div>
}

function Agenda({ events, now, live = false }: { events: CalendarEvent[]; now: Date; live?: boolean }) {
  if (!events.length) return <p className="td-empty">{live ? 'Сегодня событий нет.' : 'Событий нет.'}</p>
  const rows: ReactElement[] = []
  const current = now.getTime()
  let nowPlaced = !live
  let previousEnd: number | null = null
  events.forEach((event) => {
    const start = startOf(event), end = endOf(event), allDay = !event.start.dateTime
    if (!nowPlaced && !allDay && current < start.getTime()) { rows.push(<NowLine key="now" now={now} />); nowPlaced = true }
    if (previousEnd !== null && !allDay) {
      const gap = Math.round((start.getTime() - previousEnd) / 60000)
      if (gap >= 20) rows.push(<p className="td-gap" key={`gap-${event.id}`}>Окно {gap >= 60 ? `${Math.floor(gap / 60)} ч ${gap % 60 ? `${gap % 60} мин` : ''}`.trim() : `${gap} мин`}</p>)
    }
    const kind = kindOf(event.summary)
    const past = live && !allDay && end.getTime() < current
    rows.push(<a href="/calendar" key={event.id} className={`td-event${past ? ' past' : ''}`} data-tone={kind.tone}>
      <time>{allDay ? 'весь день' : hm(start)}{!allDay && <small>{hm(end)}</small>}</time>
      <i />
      <span><strong>{event.summary || 'Без названия'}</strong>{kind.label && <small>{kind.label}</small>}</span>
    </a>)
    if (!allDay) previousEnd = end.getTime()
  })
  if (!nowPlaced) rows.push(<NowLine key="now" now={now} />)
  return <div className="td-agenda">{rows}</div>
}

function NowLine({ now }: { now: Date }) {
  return <div className="td-now" aria-label={`Сейчас ${hm(now)}`}><span>{hm(now)}</span><i /></div>
}

function LearnPanel({ learn }: { learn: Learn | null }) {
  const view = useMemo(() => {
    if (!learn) return null
    const status = (id: string) => learn.progress[id] ?? 'none'
    const topics = learn.topics.map(([id, title, tag, deps]) => ({ id, title, tag, deps: deps ? deps.split(' ') : [], stage: id[0] }))
    const byId = Object.fromEntries(topics.map((topic) => [topic.id, topic]))
    const current = learn.current && byId[learn.current] ? byId[learn.current] : null
    const main = learn.stages.map((stage) => stage.k).filter((key) => !PARALLEL_STAGES.includes(key))
    const frontier = main.find((stage) => topics.some((topic) => topic.stage === stage && topic.tag !== 'o' && status(topic.id) !== 'self')) ?? main[main.length - 1]
    const allowed = new Set([...main.slice(0, main.indexOf(frontier) + 1), ...PARALLEL_STAGES])
    const available = topics.filter((topic) => allowed.has(topic.stage) && topic.tag !== 'o' && status(topic.id) !== 'self'
      && topic.deps.every((dep) => (RANK[status(dep)] ?? 0) >= 2) && topic.id !== current?.id)
    const stageKey = frontier
    const stageTopics = topics.filter((topic) => topic.stage === stageKey)
    const count = (value: string) => stageTopics.filter((topic) => status(topic.id) === value).length
    const stage = learn.stages.find((item) => item.k === stageKey)
    return { current, available: available.slice(0, current ? 4 : 5), stage, stages: main.length, total: stageTopics.length, self: count('self'), hint: count('hint'), seen: count('seen') }
  }, [learn])

  return <section className="td-panel td-learn" aria-labelledby="td-learn">
    <div className="td-panel-head"><h2 id="td-learn"><GraduationCap size={18} />Учёба</h2>{view?.stage && <span className="td-meta">этап {view.stage.n} из {view.stages}</span>}</div>
    {!view ? <p className="td-empty">Загружаю карту…</p> : <>
      {view.current && <div><p className="td-meta">Сейчас разбираем</p><p className="td-topic">{view.current.title}</p></div>}
      {view.stage && <>
        <div className="td-stack" role="img" aria-label={`${view.stage.title}: сам ${view.self}, с подсказкой ${view.hint}, встречалось ${view.seen} из ${view.total}`}>
          <span style={{ width: `${view.self / view.total * 100}%` }} className="self" />
          <span style={{ width: `${view.hint / view.total * 100}%` }} className="hint" />
          <span style={{ width: `${view.seen / view.total * 100}%` }} className="seen" />
        </div>
        <p className="td-legend"><span><i className="self" />Сам {view.self}</span><span><i className="hint" />С подсказкой {view.hint}</span><span><i className="seen" />Встречалось {view.seen}</span><span>Впереди {view.total - view.self - view.hint - view.seen}</span></p>
      </>}
      {view.available.length > 0 && <div className="td-chips">
        {view.current && <a className="now" href={`/learn/#${view.current.id}`}>{view.current.title}</a>}
        {view.available.map((topic) => <a key={topic.id} href={`/learn/#${topic.id}`}>{topic.title}</a>)}
      </div>}
      <a className="td-button" href="/learn/">Открыть карту</a>
    </>}
  </section>
}
