import { useState } from 'react'
import { weekKey, parseDate } from './domain'
import type { State } from './domain'
import { isCareHabit } from './habits'

export default function CareTracker({ state, today, update }: { state: State; today: string; update: (change: (state: State) => State) => void }) {
  const [date, setDate] = useState(today)
  return <div className="mission-list">
    {(['morning', 'afternoon'] as const).map(slot => {
      const label = slot === 'morning' ? 'Remedio de la mañana' : 'Remedio de la tarde'
      const day = date <= today ? date : today
      const done = state.activity.some(entry => entry.period === day && isCareHabit({ id: entry.missionId, title: entry.title }) &&
        (entry.missionId.endsWith('-' + slot) || entry.title.includes(slot === 'morning' ? 'mañana' : 'tarde')))
      return <article className="mission" key={slot}>
        <h3>{label}</h3>
        <p>{done ? 'Registrado' : 'Pendiente'}</p>
        {day === today && <button className="button secondary" disabled={done} onClick={() => update(previous => {
          const key = 'daily-care-' + slot
          if (previous.activity.some(entry => entry.missionId === key && entry.period === today)) return previous
          return { ...previous, activity: [...previous.activity, {
            id: key + ':' + today, missionId: key, stageId: 'recorded', title: label, stage: 'Administración registrada',
            week: weekKey(parseDate(today)), period: today, at: new Date().toISOString(), category: 'care', frequency: 'daily', xp: 0,
          }] }
        })}>Registrar {slot === 'morning' ? 'mañana' : 'tarde'}</button>}
      </article>
    })}
    <label className="mission-form">Consultar fecha<input type="date" value={date} max={today} onChange={event => {
      if (event.target.value && event.target.value <= today) setDate(event.target.value)
    }} /></label>
  </div>
}
