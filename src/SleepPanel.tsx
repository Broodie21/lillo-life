import { useState } from 'react'
import { defaultSleep, durationLabel, plannedSleepMinutes } from './lifestyle'
import type { SleepData, SleepRecord, SleepSchedule } from './lifestyle'

function localInput(timestamp: string) {
  const date = new Date(timestamp)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export default function SleepPanel({ data, day, onSchedule, onRecord }: {
  data?: SleepData; day: string; onSchedule: (schedule: SleepSchedule) => void; onRecord: (record: SleepRecord) => void
}) {
  const planned = data?.schedule ?? defaultSleep
  const record = data?.logs[day]
  const [schedule, setSchedule] = useState(planned)
  const [start, setStart] = useState(record ? localInput(record.startedAt) : '')
  const [wake, setWake] = useState(record ? localInput(record.wokeAt) : '')
  const [message, setMessage] = useState('')
  const target = plannedSleepMinutes(planned)
  const actual = record ? (Date.parse(record.wokeAt) - Date.parse(record.startedAt)) / 60000 : null
  return <article className="mission sleep-panel">
    <div className="mission-copy"><h3>Horario de sueño</h3>
      <p>Rutina {planned.routine} · Dormir {planned.sleep} · Despertar {planned.wake} · Meta {durationLabel(target)}</p>
      {actual !== null && record && <p>Registrado: {localInput(record.startedAt).replace('T', ' ')} a {localInput(record.wokeAt).replace('T', ' ')} · {durationLabel(actual)}</p>}
    </div>
    <details className="study-node"><summary>{record ? 'Editar sueño registrado' : 'Registrar sueño real'}</summary>
      <form className="mission-form" onSubmit={event => {
        event.preventDefault()
        const started = new Date(start)
        const woke = new Date(wake)
        if (!Number.isFinite(started.getTime()) || !Number.isFinite(woke.getTime()) || woke <= started || wake.slice(0, 10) !== day) {
          setMessage('Indica un despertar posterior al inicio y que corresponda al día consultado.')
          return
        }
        onRecord({ startedAt: started.toISOString(), wokeAt: woke.toISOString() })
        setMessage('Sueño guardado.')
      }}>
        <div className="planning-fields">
          <label>Me dormí el<input type="datetime-local" required value={start} onChange={event => setStart(event.target.value)} /></label>
          <label>Desperté el<input type="datetime-local" required value={wake} onChange={event => setWake(event.target.value)} /></label>
        </div>
        <button className="button primary">Guardar sueño</button>
      </form>
    </details>
    <details className="study-node"><summary>Editar horario de sueño</summary>
      <form className="mission-form" onSubmit={event => {
        event.preventDefault()
        if (!plannedSleepMinutes(schedule)) {
          setMessage('La hora de dormir y la de despertar deben ser distintas.')
          return
        }
        onSchedule(schedule)
        setMessage('Horario guardado.')
      }}>
        <div className="planning-fields">
          <label>Inicio de rutina<input type="time" required value={schedule.routine} onChange={event => setSchedule({ ...schedule, routine: event.target.value })} /></label>
          <label>Hora de dormir<input type="time" required value={schedule.sleep} onChange={event => setSchedule({ ...schedule, sleep: event.target.value })} /></label>
          <label>Hora de despertar<input type="time" required value={schedule.wake} onChange={event => setSchedule({ ...schedule, wake: event.target.value })} /></label>
        </div>
        <button className="button secondary">Guardar horario</button>
      </form>
    </details>
    <p role="status">{message}</p>
  </article>
}
