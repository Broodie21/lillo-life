import { useEffect, useState } from 'react'
import { careMissionId, careRecorded, careSlots, defaultCare } from './homePlan'
import type { CareSetting, CareSlot } from './homePlan'
import type { State } from './domain'

export default function DailyCare({ state, day, save, toggle }: {
  state: State; day: string; save: (slot: CareSlot, setting: CareSetting) => void; toggle: (slot: CareSlot) => void
}) {
  const [clock, setClock] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const now = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`
  return <div className="mission-list">
    {careSlots.map(slot => {
      const setting = state.care?.[slot] ?? defaultCare[slot]
      const record = state.activity.find(entry => careRecorded(entry, slot, day))
      const done = !!record
      if (setting.status === 'archived') return null
      const due = setting.reminder && now >= setting.reminder && !done && setting.status === 'active'
      return <article className="mission" key={slot}>
        <label className="stage home-check">
          <input type="checkbox" checked={done} disabled={setting.status !== 'active' || !!record && record.missionId !== careMissionId(slot)} onChange={() => toggle(slot)} />
          <span>{setting.title}</span>
        </label>
        <p className="editor-note">{setting.status === 'paused' ? 'En pausa' : due ? 'Recordatorio pendiente' : done ? 'Registrada' : 'Pendiente'}
          {setting.reminder && ` · ${setting.reminder}`}</p>
      </article>
    })}
    <details className="study-node">
      <summary>Editar cuidados y recordatorios</summary>
      <p className="editor-note">Los recordatorios se muestran aquí mientras la app está abierta.</p>
      {careSlots.map(slot => <CareForm key={slot} slot={slot} setting={state.care?.[slot] ?? defaultCare[slot]} save={save} />)}
    </details>
  </div>
}

function CareForm({ slot, setting, save }: { slot: CareSlot; setting: CareSetting; save: (slot: CareSlot, value: CareSetting) => void }) {
  const [form, setForm] = useState(setting)
  const period = slot === 'morning' ? 'Mañana' : 'Tarde'
  return <form className="mission-form care-form" onSubmit={event => {
    event.preventDefault()
    const title = form.title.trim()
    if (title) save(slot, { ...form, title })
  }}>
    <fieldset><legend>{period}</legend>
      <label>Nombre ({period.toLowerCase()})<input value={form.title} required maxLength={100}
        onChange={event => setForm({ ...form, title: event.target.value })} /></label>
      <label>Recordatorio ({period.toLowerCase()})<input type="time" value={form.reminder}
        onChange={event => setForm({ ...form, reminder: event.target.value })} /></label>
      <label>Estado ({period.toLowerCase()})<select value={form.status}
        onChange={event => setForm({ ...form, status: event.target.value as CareSetting['status'] })}>
        <option value="active">Activa</option><option value="paused">En pausa</option><option value="archived">Archivada</option>
      </select></label>
    </fieldset>
    <button className="button secondary">Guardar {period.toLowerCase()}</button>
  </form>
}
