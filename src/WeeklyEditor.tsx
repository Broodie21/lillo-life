import { useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown, ChevronUp, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  addDays, categories, cloneMission, dateKey, datedMissions, id, missionsOnDate, parseDate,
  retiredMission, templateFor, weekdayIndex, weekdays, weekKey,
} from './domain'
import type { Category, Mission, State } from './domain'
import { freshRoutine, isArchived, newStudyNode, saveItem } from './planning'
import type { StudyNode } from './planning'
import { dayOfWeek, reorderDay, reviseMission, reviseStudy, studyRuleFor, studySeriesId } from './weeklyTemplate'
import type { StudyRule } from './weeklyTemplate'
import Modal from './Modal'

type Update = (transform: (state: State) => State) => void
type Target = { itemId: string; date: string }
type Row = { key: string; title: string; description: string; time?: string; minutes?: number;
  optional?: boolean; mission?: Mission; study?: StudyRule }
type Effect = { from: string; temporary: boolean }
type Draft = { mission?: Mission; study?: StudyRule; new?: boolean; removing?: boolean }

function studyBlocks(state: State, today: string): StudyRule[] {
  const nodes = state.academy ?? []
  const distinct = new Map<string, StudyRule>()
  for (const node of nodes) {
    if (node.kind !== 'session' || !node.date || isArchived(nodes, node)) continue
    const series = studySeriesId(node)
    if (!series || distinct.has(series)) continue
    const programming = series.startsWith('programming-')
    const slot = programming ? Number(series.at(-1)) - 1 : -1
    const day = programming ? [0, 3, 6][slot] : weekdayIndex(parseDate(node.date))
    const thisWeek = dayOfWeek(today, day)
    const date = thisWeek < today ? dateKey(addDays(parseDate(thisWeek), 7)) : thisWeek
    const rule = studyRuleFor(state, series, date)
    distinct.set(series, rule ?? {
      id: series, from: today, day, title: programming ? 'Programación' : node.title,
      description: programming ? 'Sesión del programa de Desarrollo de Software, IA y Emprendimiento.' : node.description,
      time: programming ? '' : node.time, minutes: programming ? [45, 45, 150][slot] : node.minutes, optional: false,
    })
  }
  return [...distinct.values()].filter(rule => !rule.removed)
}

function addStudy(state: State, rule: StudyRule): State {
  const root = 'weekly-study-program'
  const month = 'weekly-study-month'
  const week = 'weekly-study-week'
  const nodes = state.academy ?? []
  const parents: [StudyNode['kind'], string, string | null, string][] = [
    ['program', root, null, 'Práctica adicional de programación'],
    ['month', month, root, 'Sesiones recurrentes'],
    ['week', week, month, 'Práctica semanal'],
  ]
  const missing = parents.filter(([, key]) => !nodes.some(node => node.id === key)).map(([kind, key, parentId, title]) =>
    ({ ...newStudyNode(kind, parentId), id: key, title }))
  let start = dayOfWeek(rule.from, rule.day)
  if (start < rule.from) start = dateKey(addDays(parseDate(start), 7))
  const node: StudyNode = { ...newStudyNode('session', week), id: rule.id, title: rule.title,
    description: rule.description, date: start, repeatWeekly: true, minutes: rule.minutes, time: rule.time }
  return reviseStudy({ ...state, academy: [...nodes, ...missing, node] }, rule)
}

export default function WeeklyEditor({ state, today, target, clear, update, notify }: {
  state: State; today: string; target: Target | null; clear: () => void; update: Update; notify: (message: string) => void
}) {
  const [weekday, setWeekday] = useState(target ? weekdayIndex(parseDate(target.date)) : weekdayIndex(parseDate(today)))
  const [draft, setDraft] = useState<Draft | null>(() => {
    const mission = target && [
      ...templateFor(state, target.date),
      ...datedMissions(state, target.date),
      ...datedMissions(state, target.date, true),
    ].find(item => item.id === target.itemId)
    return mission ? { mission } : null
  })
  const [saved, setSaved] = useState('')
  const [copyName, setCopyName] = useState<string | null>(null)
  const [activation, setActivation] = useState(false)
  const [preview, setPreview] = useState(today)
  const firstDate = dayOfWeek(preview, weekday)
  const selectedDate = firstDate < preview ? dateKey(addDays(parseDate(firstDate), 7)) : firstDate
  const routine = state.routine ?? freshRoutine()
  const copy = routine.templates.find(item => item.id === saved)
  const plan = (copy?.missions ?? templateFor(state, selectedDate)).filter(mission => !retiredMission(mission))
  const flexible = plan.filter(mission => mission.frequency === 'weekly')
  const blocks = copy ? [] : studyBlocks(state, preview)
  const rows: Row[] = [
    ...missionsOnDate(plan, selectedDate).map(mission => ({ ...mission, key: mission.id, mission })),
    ...blocks.filter(block => block.day === weekday).map(study => ({ ...study, key: study.id, study })),
  ]
  const order = routine.orders?.filter(rule => rule.day === weekday && rule.from <= selectedDate).at(-1)?.ids ?? []
  const ranks = new Map(order.map((key, index) => [key, index]))
  rows.sort((first, second) => (ranks.get(first.key) ?? Infinity) - (ranks.get(second.key) ?? Infinity))

  function close() { setDraft(null); clear() }

  function saveDraft(next: Draft, effect: Effect) {
    if (next.mission && retiredMission(next.mission)) {
      notify('Esa misión genérica fue retirada.')
      return
    }
    update(previous => {
      const source = previous.routine ?? freshRoutine()
      if (next.mission) {
        const mission = next.mission
        if (copy) {
          const items = next.removing ? copy.missions.filter(item => item.id !== mission.id) : saveItem(copy.missions, mission)
          return { ...previous, routine: { ...source, templates: saveItem(source.templates, { ...copy, missions: items }) } }
        }
        return reviseMission(previous, effect.from, mission.id, next.removing ? null : mission,
          effect.temporary ? dateKey(addDays(parseDate(weekKey(parseDate(effect.from))), 6)) : undefined)
      }
      if (!next.study) return previous
      const rule = { ...next.study, from: effect.from, removed: next.removing,
        until: effect.temporary ? dateKey(addDays(parseDate(weekKey(parseDate(effect.from))), 6)) : undefined }
      return next.new && !next.removing ? addStudy(previous, rule) : reviseStudy(previous, rule)
    })
    if (effect.from > today) setPreview(effect.from)
    if (next.study && !next.removing) setWeekday(next.study.day)
    close()
    notify(next.removing ? 'Actividad quitada del plan.' : 'Actividad guardada.')
  }

  function showRow(row: Row, index?: number) {
    const editable = { mission: row.mission, study: row.study }
    const move = (offset: number) => {
      const keys = rows.map(item => item.key)
      if (index === undefined) return
      const target = index + offset
      const item = keys[index]
      keys[index] = keys[target]
      keys[target] = item
      if (copy) {
        const visible = keys.map(key => copy.missions.find(item => item.id === key)!)
        const updated = { ...copy, missions: [...visible, ...copy.missions.filter(item => !keys.includes(item.id))] }
        update(previous => ({ ...previous, routine: { ...(previous.routine ?? freshRoutine()),
          templates: saveItem(previous.routine?.templates ?? [], updated) } }))
      } else update(previous => reorderDay(previous, preview, weekday, keys))
    }
    return <article className={`mission editor-row template-row ${row.study ? 'source-academy' : 'source-routine'}`} key={row.key}>
      <div className="mission-copy"><h3>{row.title}</h3><p>{[
        row.study ? 'Academy' : row.mission && categories[row.mission.category], row.time || 'Sin hora fija',
        row.minutes ? `${row.minutes} min` : '', row.optional ? 'Opcional' : '',
      ].filter(Boolean).join(' · ')}</p></div>
      <div className="row-actions">
        {index !== undefined && <>
          <button className="icon-button" disabled={index === 0} aria-label={`Subir ${row.title}`} onClick={() => move(-1)}><ChevronUp size={16} /></button>
          <button className="icon-button" disabled={index === rows.length - 1} aria-label={`Bajar ${row.title}`} onClick={() => move(1)}><ChevronDown size={16} /></button>
        </>}
        <button className="icon-button" aria-label={`Editar ${row.title}`} onClick={() => setDraft(editable)}><Pencil size={16} /></button>
        {row.mission && <button className="icon-button" aria-label={`Duplicar ${row.title}`} onClick={() =>
          setDraft({ mission: cloneMission(row.mission!, row.title + ' (copia)'), new: true })}><Copy size={16} /></button>}
        <button className="icon-button danger" aria-label={`Quitar ${row.title}`} onClick={() => setDraft({ ...editable, removing: true })}><Trash2 size={16} /></button>
      </div>
    </article>
  }

  function create(frequency: Mission['frequency'] = 'scheduled') {
    setDraft({ new: true, mission: { id: id(), title: '', description: '', category: 'movement',
      frequency, weekdays: [weekday], xp: 0, stages: [{ id: id(), label: 'Completar actividad' }] } })
  }

  return <>
    <div className="page-heading"><h1>Editar semana</h1><p>{copy ? copy.title : 'Plantilla semanal recurrente'}</p></div>
    <div className="week-days template-days" aria-label="Días de la plantilla">
      {weekdays.map((label, index) => <button key={label} className="template-day" aria-label={label}
        aria-pressed={weekday === index} onClick={() => setWeekday(index)}><span className="full-day">{label}</span><span className="short-day">{label.slice(0, 3)}</span></button>)}
    </div>
    <section><div className="section-heading"><h2>{weekdays[weekday]}</h2><button className="button primary" onClick={() => create()}><Plus size={17} /> Añadir actividad</button></div>
      {rows.length ? <div className="mission-list">{rows.map((row, index) => showRow(row, index))}</div> : <p className="empty">Sin actividades para este día.</p>}
    </section>
    <details className="study-node template-extra"><summary>Actividades flexibles de la semana</summary>
      <div className="mission-list">{flexible.map(mission => showRow({ ...mission, key: mission.id, mission }))}</div>
      <div className="actions"><button className="button secondary" onClick={() => create('weekly')}><Plus size={16} /> Añadir actividad flexible</button></div>
    </details>
    <details className="study-node template-extra"><summary>Copias de la plantilla</summary>
      <div className="filters">
        <label>Plantilla<select value={saved} onChange={event => setSaved(event.target.value)}>
          <option value="">Plantilla activa</option>{routine.templates.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <button className="button secondary" onClick={() => setCopyName('')}>Guardar una copia</button>
        {copy && <button className="button secondary" onClick={() => setActivation(true)}>Activar copia</button>}
      </div>
    </details>
    <details className="study-node template-extra" open={preview > today || undefined}><summary>Vista por fecha</summary>
      <div className="filters"><label>Fecha de referencia<input type="date" min={today} value={preview} onChange={event => {
        if (event.target.value >= today) setPreview(event.target.value)
      }} /></label><button className="button secondary" onClick={() => setPreview(today)}>Volver a hoy</button></div>
    </details>
    {draft && <ActivityEditor key={draft.mission?.id ?? draft.study?.id} draft={draft} today={today}
      weekday={weekday} savedCopy={!!copy} close={close} onSave={saveDraft} />}
    {copyName !== null && <Modal title="Guardar copia" onClose={() => setCopyName(null)}>
      <form className="mission-form" onSubmit={event => {
        event.preventDefault()
        if (!copyName.trim()) return
        const template = { id: id(), title: copyName.trim(), missions: plan.map(mission => cloneMission(mission)) }
        update(previous => ({ ...previous, routine: { ...(previous.routine ?? freshRoutine()),
          templates: [...(previous.routine?.templates ?? []), template] } }))
        setCopyName(null)
        setSaved(template.id)
      }}><label>Nombre<input required value={copyName} onChange={event => setCopyName(event.target.value)} /></label><button className="button primary">Guardar copia</button></form>
    </Modal>}
    {activation && copy && <Modal title="Activar copia" onClose={() => setActivation(false)}>
      <form className="mission-form" onSubmit={event => {
        event.preventDefault()
        const from = String(new FormData(event.currentTarget).get('start'))
        update(previous => {
          let next = previous
          for (const mission of templateFor(previous, from)) next = reviseMission(next, from, mission.id, null)
          for (const mission of copy.missions) next = reviseMission(next, from, mission.id, mission)
          return next
        })
        setActivation(false)
        setSaved('')
        notify('Copia activada.')
      }}><label>Fecha de inicio<input name="start" type="date" required min={today} defaultValue={today} /></label><button className="button primary">Activar copia</button></form>
    </Modal>}
  </>
}

function ActivityEditor({ draft, today, weekday, savedCopy, close, onSave }: {
  draft: Draft; today: string; weekday: number; savedCopy: boolean; close: () => void; onSave: (draft: Draft, effect: Effect) => void
}) {
  const [mission, setMission] = useState(draft.mission)
  const [study, setStudy] = useState(draft.study)
  const [mode, setMode] = useState('future')
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const activity = study ?? mission!
  function submit(event: FormEvent) {
    event.preventDefault()
    const title = activity.title.trim()
    const stages = mission?.stages.map(stage => ({ ...stage, label: stage.label.trim() }))
    if (!draft.removing && (!title || (!study && (!stages?.every(stage => stage.label) ||
      (mission?.frequency === 'scheduled' && !mission.weekdays?.length))))) {
      setError('Completa el nombre, los días y las etapas de la actividad.')
      return
    }
    if (study) onSave({ ...draft, mission: undefined, study: { ...study, title } }, { from: mode === 'date' ? date : today, temporary: mode === 'week' })
    else if (mission && stages) onSave({ ...draft, mission: { ...mission, title, stages } }, { from: mode === 'date' ? date : today, temporary: mode === 'week' })
  }
  return <Modal title={draft.removing ? 'Quitar actividad' : draft.new ? 'Añadir actividad' : 'Editar actividad'} onClose={close}>
    <form className="mission-form" onSubmit={submit}>
      {draft.removing ? <p>«{activity.title}» se quitará del plan para el alcance elegido. Su historial se conserva.</p> : <>
        <label>Nombre<input required maxLength={100} value={activity.title} onChange={event => {
          if (study) setStudy({ ...study, title: event.target.value })
          else setMission({ ...mission!, title: event.target.value })
        }} /></label>
        <label>Descripción<textarea rows={2} value={activity.description} onChange={event => {
          if (study) setStudy({ ...study, description: event.target.value })
          else setMission({ ...mission!, description: event.target.value })
        }} /></label>
        <div className="planning-fields">
          <label>Categoría<select value={study ? 'academy' : mission!.category} disabled={!!draft.study} onChange={event => {
            const value = event.target.value
            if (value === 'academy') {
              setStudy({ id: `weekly-study-${id()}`, from: today, day: weekday, title: activity.title,
                description: activity.description, time: activity.time ?? '', minutes: activity.minutes ?? 45, optional: activity.optional ?? false })
            } else {
              setStudy(undefined)
              setMission({ ...mission!, title: activity.title, description: activity.description,
                category: value as Category, frequency: value === 'habit' ? 'daily' : value === 'relationship' ? 'weekly' : mission!.frequency })
            }
          }}>
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            {(draft.new && !savedCopy || study) && <option value="academy">Programación · Academy</option>}
          </select></label>
          <label>Hora de inicio<input type="time" value={activity.time ?? ''} onChange={event => {
            if (study) setStudy({ ...study, time: event.target.value })
            else setMission({ ...mission!, time: event.target.value })
          }} /></label>
          <label>Duración (min)<input type="number" min="0" max="1440" value={activity.minutes || ''} onChange={event => {
            if (study) setStudy({ ...study, minutes: Number(event.target.value) })
            else setMission({ ...mission!, minutes: Number(event.target.value) })
          }} /></label>
        </div>
        <label className="mission-option"><input type="checkbox" checked={activity.optional ?? false} onChange={event => {
          if (study) setStudy({ ...study, optional: event.target.checked })
          else setMission({ ...mission!, optional: event.target.checked })
        }} /> Actividad opcional</label>
        {study ? <label>Día<select value={study.day} onChange={event => setStudy({ ...study, day: Number(event.target.value) })}>
          {weekdays.map((label, index) => <option value={index} key={label}>{label}</option>)}
        </select></label> : mission && <details className="study-node"><summary>Días, XP y etapas</summary>
          <div className="planning-fields">
            <label>Frecuencia<select value={mission.frequency} disabled={mission.category === 'habit' || mission.category === 'relationship'}
              onChange={event => setMission({ ...mission, frequency: event.target.value as Mission['frequency'],
                weekdays: mission.weekdays?.length ? mission.weekdays : [weekday] })}>
              <option value="scheduled">Días seleccionados</option><option value="daily">Diaria</option><option value="weekly">Flexible en la semana</option>
            </select></label>
            <label>XP total<input type="number" required min="0" max="10000" value={mission.xp} onChange={event =>
              setMission({ ...mission, xp: Number(event.target.value) })} /></label>
          </div>
          {mission.frequency === 'scheduled' && <fieldset><legend>Días de la semana</legend><div className="weekday-options">
            {weekdays.map((label, index) => <label key={label}><input type="checkbox" checked={mission.weekdays?.includes(index) ?? false}
              onChange={event => setMission({ ...mission, weekdays: event.target.checked
                ? [...(mission.weekdays ?? []), index] : mission.weekdays?.filter(day => day !== index) })} />{label}</label>)}
          </div></fieldset>}
          <fieldset><legend>Etapas</legend>
            {mission.stages.map((stage, index) => <div className="stage-input" key={stage.id}>
              <input aria-label={`Etapa ${index + 1}`} value={stage.label} onChange={event =>
                setMission({ ...mission, stages: saveItem(mission.stages, { ...stage, label: event.target.value }) })} />
              <button className="icon-button danger" type="button" disabled={mission.stages.length === 1}
                aria-label={`Quitar etapa ${index + 1}`} onClick={() => setMission({ ...mission, stages: mission.stages.filter(item => item.id !== stage.id) })}><Trash2 size={16} /></button>
            </div>)}
            <button className="button secondary" type="button" onClick={() => setMission({ ...mission, stages: [...mission.stages, { id: id(), label: '' }] })}>Añadir etapa</button>
          </fieldset>
        </details>}
      </>}
      {!savedCopy && <label>Aplicar cambios<select value={mode} onChange={event => setMode(event.target.value)}>
        <option value="future">Todas las ocurrencias futuras</option><option value="date">Desde una fecha</option>
        {!(draft.new && study) && <option value="week">Solo esta semana</option>}
      </select></label>}
      {mode === 'date' && <label>Fecha de inicio<input type="date" required min={today} value={date} onChange={event => setDate(event.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className={`button ${draft.removing ? 'danger' : 'primary'}`}>{draft.removing ? 'Quitar actividad' : 'Guardar actividad'}</button>
    </form>
  </Modal>
}
