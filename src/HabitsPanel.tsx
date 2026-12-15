import { useState } from 'react'
import { availableHabits, habitRecord, habitStats, habitStatuses, recentHabitDays } from './habits'
import type { Habit, HabitRecord, HabitStatus } from './habits'
import { dateLabel, parseDate, weekdays } from './domain'
import type { State } from './domain'
import Modal from './Modal'

const reasons = ['Tiempo con mi pareja', 'Trabajo u obligaciones', 'Cansancio', 'Otro motivo']

export default function HabitsPanel({ state, today, update, initialDate, compact = false }: {
  state: State; today: string; update: (change: (previous: State) => State) => void; initialDate?: string; compact?: boolean
}) {
  const [selected, setSelected] = useState<Habit | null>(null)
  const [history, setHistory] = useState<string | null>(null)
  const habits = availableHabits(state, today)
  return <>
    {(['abstinence', 'activity'] as const).map(kind => <section className="habit-category" key={kind}>
      <h3>{kind === 'abstinence' ? 'Hábitos de abstinencia' : 'Hábitos de actividad'}</h3>
      <div className="mission-list">{habits.filter(habit => habit.kind === kind).map(habit => {
        const stats = habitStats(state, habit, today)
        return <article key={habit.id} className="mission habit-card">
          <h4>{habit.title}</h4>
          <p>{stats.current} días de racha · Mejor {stats.best} · Total {stats.total}</p>
          <p>{stats.weekDone} cumplidos esta semana</p>
          <div className="habit-days" aria-label="Últimos siete días">{recentHabitDays(today).map(day => {
            const status = habitRecord(state, habit, day).status
            const label = dateLabel(parseDate(day), { weekday: 'short', day: 'numeric', month: 'short' })
            return <span className={`habit-day habit-${status}`} key={day} title={`${label} · ${habitStatuses[status]}`} aria-label={`${label} · ${habitStatuses[status]}`}>
              {parseDate(day).getDate()} {status === 'done' ? '✓' : status === 'missed' ? '×' : status === 'rest' ? '○' : status === 'unplanned' ? '–' : '·'}
            </span>
          })}</div>
          <div className="actions"><button className="button secondary" onClick={() => setSelected(habit)}>Registrar día</button>
            <button className="button secondary" onClick={() => setHistory(history === habit.id ? null : habit.id)} aria-expanded={history === habit.id}>Historial</button></div>
          {history === habit.id && <ul className="habit-history">{stats.history.length ? [...stats.history].reverse().map(record =>
            <li key={record.date}>{record.date} · {habitStatuses[record.status]}{record.reason && ' · ' + record.reason}{record.note && <p>{record.note}</p>}</li>)
            : <li>Aún no hay registros.</li>}</ul>}
          {!compact && habit.kind === 'activity' && <details className="study-node"><summary>Frecuencia semanal</summary>
            <fieldset className="habit-days" aria-label="Días planificados">{weekdays.map((label, index) => <label key={label}>
              <input type="checkbox" checked={habit.days.includes(index)} onChange={event => {
                const isChecked = event.target.checked
                update(previous => {
                  const days = previous.habitSchedules?.[habit.id] ?? habit.days
                  return { ...previous, habitSchedules: { ...previous.habitSchedules, [habit.id]: isChecked ?
                    [...new Set([...days, index])].sort() : days.filter(day => day !== index) } }
                })
              }} /> {label}
            </label>)}</fieldset>
          </details>}
        </article>
      })}</div>
    </section>)}
    {selected && <HabitEditor habit={selected} state={state} today={today} start={initialDate ?? today}
      close={() => setSelected(null)} save={(date, record) => {
        update(previous => ({ ...previous, habitRecords: { ...previous.habitRecords,
          [selected.id]: { ...previous.habitRecords?.[selected.id], [date]: record },
        } }))
        setSelected(null)
      }} />}
  </>
}

function HabitEditor({ habit, state, today, start, close, save }: {
  habit: Habit; state: State; today: string; start: string; close: () => void; save: (date: string, record: HabitRecord) => void
}) {
  const [date, setDate] = useState(start <= today ? start : today)
  const [record, setRecord] = useState(() => habitRecord(state, habit, date))
  return <Modal title={habit.title} onClose={close}>
    <form className="mission-form" onSubmit={event => {
      event.preventDefault()
      if (date && date <= today) save(date, record)
    }}>
      <label>Fecha<input type="date" required max={today} value={date} onChange={event => {
        const next = event.target.value
        if (!next || next > today) return
        setDate(next)
        setRecord(habitRecord(state, habit, next))
      }} /></label>
      <label>Estado<select value={record.status} onChange={event => setRecord({ ...record, status: event.target.value as HabitStatus })}>
        {Object.entries(habitStatuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <label>Motivo<select value={record.reason} onChange={event => setRecord({ ...record, reason: event.target.value })}>
        <option value="">Sin motivo</option>{reasons.map(reason => <option key={reason}>{reason}</option>)}
      </select></label>
      <label>Nota<textarea rows={3} maxLength={500} value={record.note} onChange={event => setRecord({ ...record, note: event.target.value })} /></label>
      <button className="button primary">Guardar registro</button>
    </form>
  </Modal>
}
