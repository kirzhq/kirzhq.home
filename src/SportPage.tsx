import { Check, ChevronLeft, ChevronRight, Plus, Trash2, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

type PlanId = 'A' | 'B'
type Exercise = { name: string; sets: number; reps: string; top: number; rest: string; unit: 'кг' | 'с' | '' }
type SetEntry = { w: string; r: string; done: boolean }
type Entry = { name: string; sets: SetEntry[] }
type WorkoutData = { exercises: Entry[]; cardio: { done: boolean; min: string }; note: string }
type Workout = { date: string; plan: PlanId; data: WorkoutData }

// план из переписки: full body 3 раза в неделю, А и Б чередуются
const PLANS: Record<PlanId, { exercises: Exercise[]; cardio: string }> = {
  A: {
    exercises: [
      { name: 'Приседания со штангой', sets: 3, reps: '8–10', top: 10, rest: '90 с', unit: 'кг' },
      { name: 'Жим штанги лёжа', sets: 3, reps: '8–10', top: 10, rest: '90 с', unit: 'кг' },
      { name: 'Тяга верхнего блока к груди', sets: 3, reps: '10–12', top: 12, rest: '60–75 с', unit: 'кг' },
      { name: 'Румынская тяга с гантелями', sets: 3, reps: '10–12', top: 12, rest: '75 с', unit: 'кг' },
      { name: 'Жим гантелей сидя над головой', sets: 3, reps: '10–12', top: 12, rest: '60 с', unit: 'кг' },
      { name: 'Планка', sets: 3, reps: '30–45 с', top: 45, rest: '45 с', unit: 'с' },
    ],
    cardio: '15 мин ровно: дорожка под наклоном 8–12% или эллипс',
  },
  B: {
    exercises: [
      { name: 'Жим ногами в тренажёре', sets: 3, reps: '10–12', top: 12, rest: '90 с', unit: 'кг' },
      { name: 'Тяга штанги или гантели в наклоне', sets: 3, reps: '8–10', top: 10, rest: '90 с', unit: 'кг' },
      { name: 'Жим гантелей на наклонной скамье', sets: 3, reps: '10–12', top: 12, rest: '75 с', unit: 'кг' },
      { name: 'Выпады с гантелями', sets: 3, reps: '10 на ногу', top: 10, rest: '60–75 с', unit: 'кг' },
      { name: 'Подтягивания (или гравитрон)', sets: 3, reps: 'макс., до 12', top: 12, rest: '75 с', unit: '' },
      { name: 'Подъём ног в висе или скручивания', sets: 3, reps: '12–15', top: 15, rest: '45 с', unit: '' },
    ],
    cardio: '10–12 мин интервалов: 30 с быстро / 60 с спокойно (велотренажёр или гребной)',
  },
}
const LETTER: Record<PlanId, string> = { A: 'А', B: 'Б' }

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const shift = (day: string, days: number) => { const date = new Date(`${day}T12:00:00`); date.setDate(date.getDate() + days); return iso(date) }
const dayLabel = (day: string) => new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00`))
const shortLabel = (day: string) => new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${day}T12:00:00`))
// понедельник недели, в которую входит день
const weekStart = (day: string) => { const date = new Date(`${day}T12:00:00`); return shift(day, -((date.getDay() + 6) % 7)) }

function csrfToken() {
  return decodeURIComponent(document.cookie.split('; ').find((item) => item.startsWith('XSRF-TOKEN='))?.split('=').slice(1).join('=') ?? '')
}

// последний раз, когда упражнение делали до этого дня
function previous(history: Workout[], name: string, before: string) {
  for (const workout of history) {
    if (workout.date >= before) continue
    const entry = workout.data.exercises.find((item) => item.name === name)
    if (entry && entry.sets.some((set) => set.done)) return { date: workout.date, sets: entry.sets.filter((set) => set.done) }
  }
  return null
}

function blank(plan: PlanId, history: Workout[], day: string): WorkoutData {
  return {
    exercises: PLANS[plan].exercises.map((exercise) => {
      const last = previous(history, exercise.name, day)
      const weight = last?.sets.at(-1)?.w ?? ''
      return { name: exercise.name, sets: Array.from({ length: exercise.sets }, () => ({ w: weight, r: '', done: false })) }
    }),
    cardio: { done: false, min: '' },
    note: '',
  }
}

const doneSets = (data: WorkoutData) => data.exercises.reduce((sum, entry) => sum + entry.sets.filter((set) => set.done).length, 0)
const totalSets = (data: WorkoutData) => data.exercises.reduce((sum, entry) => sum + entry.sets.length, 0)

let memo: Workout[] | undefined

export default function SportPage() {
  const today = iso(new Date())
  const [history, setHistory] = useState<Workout[]>(() => memo ?? [])
  const [loading, setLoading] = useState(!memo)
  const [error, setError] = useState('')
  const [day, setDay] = useState(today)
  const [draft, setDraft] = useState<Workout | null>(null)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const saveTimer = useRef<number>(undefined)

  useEffect(() => {
    fetch('/api/workouts').then((response) => response.ok ? response.json() : Promise.reject())
      .then((items: Workout[]) => { memo = items; setHistory(items) })
      .catch(() => setError('Не удалось загрузить дневник'))
      .finally(() => setLoading(false))
  }, [])

  const saved = history.find((workout) => workout.date === day) ?? null
  // следующая по очереди: противоположная последней тренировке до выбранного дня
  const nextPlan: PlanId = history.find((workout) => workout.date < day)?.plan === 'A' ? 'B' : 'A'

  useEffect(() => {
    if (loading) return
    setDraft(saved ?? { date: day, plan: nextPlan, data: blank(nextPlan, history, day) })
    setStatus('idle')
    // пересобираем черновик только при смене дня или после загрузки
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, loading])

  function persist(next: Workout) {
    setDraft(next)
    window.clearTimeout(saveTimer.current)
    setStatus('saving')
    saveTimer.current = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/workouts/${next.date}?plan=${next.plan}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() }, body: JSON.stringify(next.data),
        })
        if (!response.ok) throw new Error()
        setHistory((items) => { const rest = items.filter((item) => item.date !== next.date); const merged = [next, ...rest].sort((a, b) => b.date.localeCompare(a.date)); memo = merged; return merged })
        setStatus('saved')
      } catch { setStatus('error') }
    }, 700)
  }

  function update(change: (data: WorkoutData) => void) {
    if (!draft) return
    const data: WorkoutData = structuredClone(draft.data)
    change(data)
    persist({ ...draft, data })
  }

  function switchPlan(plan: PlanId) {
    if (!draft || draft.plan === plan) return
    if (doneSets(draft.data) > 0 && !window.confirm('Отмеченные подходы этого дня сбросятся. Переключить?')) return
    persist({ date: day, plan, data: blank(plan, history, day) })
  }

  async function remove() {
    if (!saved || !window.confirm(`Удалить запись за ${dayLabel(day)}?`)) return
    window.clearTimeout(saveTimer.current)
    const response = await fetch(`/api/workouts/${day}`, { method: 'DELETE', headers: { 'X-XSRF-TOKEN': csrfToken() } })
    if (!response.ok) { setStatus('error'); return }
    const rest = history.filter((item) => item.date !== day)
    memo = rest; setHistory(rest)
    const plan: PlanId = rest.find((workout) => workout.date < day)?.plan === 'A' ? 'B' : 'A'
    setDraft({ date: day, plan, data: blank(plan, rest, day) }); setStatus('idle')
  }

  const week = useMemo(() => {
    const start = weekStart(today)
    return history.filter((workout) => workout.date >= start && workout.date <= shift(start, 6) && doneSets(workout.data) > 0).length
  }, [history, today])
  const recent = history.filter((workout) => doneSets(workout.data) > 0 || workout.data.cardio.done).slice(0, 12)

  const statusText = { idle: '', saving: 'Сохраняю…', saved: 'Сохранено', error: 'Не сохранилось, проверь сеть' }[status]

  return <div className="sp-wrap">
    <header className="td-head">
      <div>
        <p className="td-kicker">Сушка · full body 3 раза в неделю</p>
        <h1>Спорт</h1>
      </div>
      <p className="sp-week">На этой неделе <b>{week} из 3</b></p>
    </header>

    {error && <p className="td-empty error">{error}</p>}

    <div className="sp-grid">
      <section className="td-panel sp-day">
        <div className="sp-day-head">
          <div className="sp-date">
            <button type="button" onClick={() => setDay(shift(day, -1))} aria-label="Предыдущий день"><ChevronLeft size={18} /></button>
            <strong>{dayLabel(day)}</strong>
            <button type="button" onClick={() => setDay(shift(day, 1))} aria-label="Следующий день" disabled={day >= today}><ChevronRight size={18} /></button>
            {day !== today && <button type="button" className="sp-today" onClick={() => setDay(today)}>Сегодня</button>}
          </div>
          <div className="sp-plan" role="group" aria-label="Тренировка">
            {(['A', 'B'] as PlanId[]).map((plan) => <button key={plan} type="button" aria-pressed={draft?.plan === plan} onClick={() => switchPlan(plan)}>Тренировка {LETTER[plan]}</button>)}
          </div>
        </div>
        {!saved && draft && <p className="sp-hint">По очереди сегодня — тренировка {LETTER[nextPlan]}. Отметь первый подход, и запись сохранится.</p>}

        {loading || !draft ? <p className="td-empty">Загружаю…</p> : <>
          <ol className="sp-exercises">
            {draft.data.exercises.map((entry, index) => {
              const exercise = PLANS[draft.plan].exercises.find((item) => item.name === entry.name)
              const last = previous(history, entry.name, day)
              const grow = exercise && last && last.sets.length >= exercise.sets && last.sets.every((set) => Number(set.r) >= exercise.top)
              return <li key={entry.name} className="sp-ex">
                <div className="sp-ex-head">
                  <strong>{entry.name}</strong>
                  {exercise && <small>{exercise.sets} × {exercise.reps} · отдых {exercise.rest}</small>}
                  {last && <small className="sp-last">Прошлый раз ({shortLabel(last.date)}): {last.sets.map((set) => set.w ? `${set.w}×${set.r || '–'}` : set.r || '–').join(', ')}</small>}
                  {grow && <small className="sp-grow"><TrendingUp size={13} /> Все подходы на верхней границе — добавь вес</small>}
                </div>
                <div className="sp-sets">
                  {entry.sets.map((set, setIndex) => <div key={setIndex} className={`sp-set${set.done ? ' done' : ''}`}>
                    <span className="sp-n">{setIndex + 1}</span>
                    {exercise?.unit !== 'с' && <label><input inputMode="decimal" value={set.w} placeholder="вес" onChange={(event) => update((data) => { data.exercises[index].sets[setIndex].w = event.target.value.replace(',', '.') })} /><em>кг</em></label>}
                    <label><input inputMode="numeric" value={set.r} placeholder={exercise?.unit === 'с' ? 'сек' : 'повт'} onChange={(event) => update((data) => { data.exercises[index].sets[setIndex].r = event.target.value })} /><em>{exercise?.unit === 'с' ? 'с' : 'раз'}</em></label>
                    <button type="button" className="sp-check" aria-pressed={set.done} aria-label={`Подход ${setIndex + 1} сделан`} onClick={() => update((data) => { data.exercises[index].sets[setIndex].done = !set.done })}><Check size={16} /></button>
                  </div>)}
                  <button type="button" className="sp-add" onClick={() => update((data) => { const sets = data.exercises[index].sets; sets.push({ w: sets.at(-1)?.w ?? '', r: '', done: false }) })}><Plus size={14} />подход</button>
                </div>
              </li>
            })}
          </ol>

          <div className={`sp-cardio${draft.data.cardio.done ? ' done' : ''}`}>
            <div><strong>Кардио</strong><small>{PLANS[draft.plan].cardio}</small></div>
            <label><input inputMode="numeric" value={draft.data.cardio.min} placeholder="мин" onChange={(event) => update((data) => { data.cardio.min = event.target.value })} /><em>мин</em></label>
            <button type="button" className="sp-check" aria-pressed={draft.data.cardio.done} aria-label="Кардио сделано" onClick={() => update((data) => { data.cardio.done = !data.cardio.done })}><Check size={16} /></button>
          </div>

          <textarea className="sp-note" rows={2} placeholder="Заметка: самочувствие, что заменил, что болело" value={draft.data.note} onChange={(event) => update((data) => { data.note = event.target.value })} />

          <footer className="sp-foot">
            <span>{doneSets(draft.data)} из {totalSets(draft.data)} подходов{statusText && <> · <i className={status}>{statusText}</i></>}</span>
            {saved && <button type="button" onClick={remove}><Trash2 size={15} />Удалить запись</button>}
          </footer>
        </>}
      </section>

      <aside className="td-col">
        <section className="td-panel">
          <div className="td-panel-head"><h2>Дневник</h2></div>
          {recent.length === 0 ? <p className="td-empty">Пока пусто. Первая отметка появится здесь.</p> : <ul className="sp-history">
            {recent.map((workout) => <li key={workout.date}><button type="button" aria-current={workout.date === day ? 'true' : undefined} onClick={() => setDay(workout.date)}>
              <span className="sp-badge">{LETTER[workout.plan]}</span>
              <span><strong>{shortLabel(workout.date)}</strong><small>{doneSets(workout.data)}/{totalSets(workout.data)} подходов{workout.data.cardio.done ? ' · кардио' : ''}</small></span>
            </button></li>)}
          </ul>}
        </section>
        <details className="td-panel sp-tips">
          <summary>Как прогрессировать</summary>
          <ul>
            <li>В каждом подходе 1–2 повтора в запасе, до отказа не нужно.</li>
            <li>Все подходы на верхней границе повторов — в следующий раз +2,5 кг.</li>
            <li>Первые 2 недели — вполсилы, отрабатывай технику.</li>
            <li>Раз в 6–8 недель лёгкая неделя: на подход меньше и на ~20% легче.</li>
            <li>Дефицит −300…500 ккал, белок 1,6–2 г/кг, 8–10 тыс. шагов, сон 7–8 ч.</li>
          </ul>
        </details>
      </aside>
    </div>
  </div>
}
