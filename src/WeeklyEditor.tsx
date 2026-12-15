import { useState } from 'react'
import type { FormEvent } from 'react'
import { ChevronDown, ChevronUp, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  addDays, categories, cloneMission, dateKey, datedMissions, id, missionsFor, missionsOnDate, parseDate,
  retiredMission, templateFor, weekdayIndex, weekdays, weekKey,
} from './domain'
import type { Category, Mission, State } from './domain'
import { freshRoutine, isArchived, newStudyNode, saveItem } from './planning'
import type { StudyNode } from './planning'
import { dayOfWeek, reorderDay, restoreOriginalRoutine, reviseMission, reviseStudy, studyRuleFor, studySeriesId } from './weeklyTemplate'
import type { StudyRule } from './weeklyTemplate'
import Modal from './Modal'
import { displayMission, isScheduledWalk, isSleepCheckbox } from './lifestyle'

type Update = (transform: (state: State) => State) => void
type Target = { itemId: string; date: string }
type Row = { key: string; title: string; description: string; time?: string; minutes?: number;
  optional?: boolean; mission?: Mission; study?: StudyRule }
type Effect = { from: string }
type Draft = { mission?: Mission; study?: StudyRule; new?: boolean; removing?: boolean }

function studyBlocks(state: State, today: string, includeTemporary: boolean): StudyRule[] {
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
    const rule = studyRuleFor(state, series, date, includeTemporary)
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

export default function WeeklyEditor({ state, today, calendarWeek, target, clear, update, notify }: {
  state: State; today: string; calendarWeek: string; target: Target | null; clear: () => void; update: Update; notify: (message: string) => void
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
  const currentWeek = weekKey(parseDate(today))
  const futureWeek = dateKey(addDays(parseDate(currentWeek), 7))
  const [scope, setScope] = useState<'recurring' | 'week'>(target ? 'week' : 'recurring')
  const [selectedWeek, setSelectedWeek] = useState(calendarWeek < currentWeek ? currentWeek : calendarWeek)
  const [dayOnly, setDayOnly] = useState(false)
  const [duplicateTarget, setDuplicateTarget] = useState('')
  const [restore, setRestore] = useState(false)
  const [preview, setPreview] = useState(futureWeek)
  const weekMode = scope === 'week'
  const firstDate = dayOfWeek(preview, weekday)
  const selectedDate = weekMode ? dayOfWeek(selectedWeek, weekday) : firstDate < preview ? dateKey(addDays(parseDate(firstDate), 7)) : firstDate
  const scopeStart = weekMode ? dayOnly ? selectedDate : selectedWeek < today ? today : selectedWeek : futureWeek
  const scopeEnd = weekMode ? dayOnly ? selectedDate : dateKey(addDays(parseDate(selectedWeek), 6)) : undefined
  const locked = weekMode && selectedDate < today
  const routine = state.routine ?? freshRoutine()
  const copy = weekMode ? undefined : routine.templates.find(item => item.id === saved)
  const plan = (copy?.missions ?? templateFor(state, selectedDate,
    weekMode ? missionsFor(state, selectedWeek) : undefined, weekMode)).filter(mission => !retiredMission(mission) && !isSleepCheckbox(mission)).map(displayMission)
  const flexible = (weekMode && locked ? templateFor(state, scopeStart, missionsFor(state, selectedWeek)) : plan)
    .filter(mission => mission.frequency === 'weekly')
  const blocks = copy ? [] : studyBlocks(state, weekMode ? selectedWeek : preview, weekMode)
  const rows: Row[] = [
    ...missionsOnDate(plan, selectedDate).map(mission => ({ ...mission, key: mission.id, mission })),
    ...blocks.filter(block => block.day === weekday).map(study => ({ ...study, key: study.id, study })),
  ]
  const order = routine.orders?.filter(rule => rule.day === weekday && rule.from <= selectedDate && (!rule.until || weekMode && rule.until >= selectedDate)).at(-1)?.ids ?? []
  const ranks = new Map(order.map((key, index) => [key, index]))
  rows.sort((first, second) => (ranks.get(first.key) ?? Infinity) - (ranks.get(second.key) ?? Infinity))

  function close() { setDraft(null); clear() }

  function saveDraft(next: Draft, effect: Effect) {
    if (next.mission && (retiredMission(next.mission) || isSleepCheckbox(next.mission))) {
      notify(next.mission && isSleepCheckbox(next.mission) ? 'El sueño se registra con las horas reales en Mi semana.' : 'Esa misión genérica fue retirada.')
      return
    }
    update(previous => {
      const source = previous.routine ?? freshRoutine()
      if (next.mission) {
        const mission = displayMission(next.mission)
        if (copy) {
          const items = next.removing ? copy.missions.filter(item => item.id !== mission.id) : saveItem(copy.missions, mission)
          return { ...previous, routine: { ...source, templates: saveItem(source.templates, { ...copy, missions: items }) } }
        }
        return reviseMission(previous, effect.from, mission.id, next.removing ? null : mission,
          scopeEnd)
      }
      if (!next.study) return previous
      const rule = { ...next.study, from: effect.from, removed: next.removing,
        until: scopeEnd }
      return next.new && !next.removing ? addStudy(previous, rule) : reviseStudy(previous, rule)
    })
    if (!weekMode && effect.from > futureWeek) setPreview(effect.from)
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
      } else update(previous => reorderDay(previous, weekMode ? scopeStart : preview, weekday, keys, scopeEnd))
    }
    return <article className={`mission editor-row template-row ${row.study ? 'source-academy' : 'source-routine'}`} key={row.key}>
      <div className="mission-copy"><h3>{row.title}</h3><p>{[
        row.study ? 'Academy' : row.mission && categories[row.mission.category], row.time || 'Sin hora fija',
        row.minutes ? `${row.minutes} min` : '', row.optional ? 'Opcional' : '',
      ].filter(Boolean).join(' · ')}</p></div>
      <div className="row-actions">
        {index !== undefined && <>
          <button className="icon-button" disabled={locked || index === 0} aria-label={`Subir ${row.title}`} onClick={() => move(-1)}><ChevronUp size={16} /></button>
          <button className="icon-button" disabled={locked || index === rows.length - 1} aria-label={`Bajar ${row.title}`} onClick={() => move(1)}><ChevronDown size={16} /></button>
        </>}
        <button className="icon-button" disabled={locked} aria-label={`Editar ${row.title}`} onClick={() => setDraft(editable)}><Pencil size={16} /></button>
        {row.mission && <button className="icon-button" disabled={locked} aria-label={`Duplicar ${row.title}`} onClick={() =>
          setDraft({ mission: cloneMission(row.mission!, row.title + ' (copia)'), new: true })}><Copy size={16} /></button>}
        <button className="icon-button danger" disabled={locked} aria-label={`Quitar ${row.title}`} onClick={() => setDraft({ ...editable, removing: true })}><Trash2 size={16} /></button>
      </div>
    </article>
  }

  function create(frequency: Mission['frequency'] = 'scheduled') {
    setDraft({ new: true, mission: { id: id(), title: '', description: '', category: 'movement',
      frequency, weekdays: [weekday], xp: 0, stages: [{ id: id(), label: 'Completar actividad' }] } })
  }

  return <>
    <div className="page-heading"><h1>Editar semana</h1></div>
    <div className="actions scope-switch" aria-label="Alcance de edición">
      <button className="button secondary" aria-pressed={!weekMode} onClick={() => { setScope('recurring'); setDraft(null) }}>Plantilla recurrente</button>
      <button className="button secondary" aria-pressed={weekMode} onClick={() => { setScope('week'); setDraft(null) }}>Semana específica</button>
    </div>
    {weekMode ? <div className="filters"><label>Semana del calendario<input aria-label="Semana del calendario" type="date" min={currentWeek} value={selectedWeek}
      onChange={event => { if (event.target.value >= currentWeek) setSelectedWeek(weekKey(parseDate(event.target.value))) }} /></label>
      <label className="stage"><input type="checkbox" checked={dayOnly} onChange={event => setDayOnly(event.target.checked)} /> Solo el día seleccionado</label></div> :
      <p className="editor-note">{copy?.title ?? 'Los cambios se aplican desde la próxima semana o la fecha que elijas.'}</p>}
    {locked && <p className="editor-note">El plan de los días anteriores se conserva.</p>}
    <div className="week-days template-days" aria-label="Días de la plantilla">
      {weekdays.map((label, index) => <button key={label} className="template-day" aria-label={label}
        aria-pressed={weekday === index} onClick={() => setWeekday(index)}><span className="full-day">{label}</span><span className="short-day">{label.slice(0, 3)}</span></button>)}
    </div>
    <section><div className="section-heading"><h2>{weekdays[weekday]}{routine.dayLabels?.[weekday] && ' · ' + routine.dayLabels[weekday]}</h2><button className="button primary" disabled={locked} onClick={() => create()}><Plus size={17} /> Añadir actividad</button></div>
      {rows.length ? <div className="mission-list">{rows.map((row, index) => showRow(row, index))}</div> : <p className="empty">Sin actividades para este día.</p>}
    </section>
    {!weekMode && !copy && <details className="study-node template-extra"><summary>Duplicar actividades a otro día</summary>
      <form className="mission-form" onSubmit={event => {
        event.preventDefault()
        if (!duplicateTarget) return
        const destination = Number(duplicateTarget)
        const activities = rows.flatMap(row => row.mission?.frequency === 'scheduled'
          ? [{ ...cloneMission(row.mission), weekdays: [destination] }] : [])
        update(previous => activities.reduce((next, mission) => reviseMission(next, scopeStart, mission.id, mission), previous))
        setWeekday(destination)
        setDuplicateTarget('')
        notify(activities.length ? 'Actividades duplicadas.' : 'Este día no tiene actividades programadas para duplicar.')
      }}>
        <label>Día de destino<select required value={duplicateTarget} onChange={event => setDuplicateTarget(event.target.value)}>
          <option value="">Elegir día</option>{weekdays.map((label, index) => index !== weekday && <option key={label} value={index}>{label}</option>)}
        </select></label><button className="button secondary">Duplicar día</button>
      </form></details>}
    {!(weekMode && dayOnly) && <details className="study-node template-extra"><summary>Actividades flexibles de la semana</summary>
      <div className="mission-list">{flexible.map(mission => showRow({ ...mission, key: mission.id, mission }))}</div>
      <div className="actions"><button className="button secondary" disabled={locked} onClick={() => create('weekly')}><Plus size={16} /> Añadir actividad flexible</button></div>
    </details>}
    {!weekMode && <details className="study-node template-extra"><summary>Copias y restauración de la plantilla</summary>
      <div className="filters">
        <label>Plantilla<select value={saved} onChange={event => setSaved(event.target.value)}>
          <option value="">Plantilla activa</option>{routine.templates.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <button className="button secondary" onClick={() => setCopyName('')}>Guardar una copia</button>
        {copy && <button className="button secondary" onClick={() => setActivation(true)}>Activar copia</button>}
        {routine.original && <button className="button secondary" onClick={() => setRestore(true)}>Restaurar plantilla original</button>}
      </div>
    </details>}
    {!weekMode && <details className="study-node template-extra" open={preview > futureWeek || undefined}><summary>Vista por fecha</summary>
      <div className="filters"><label>Fecha de referencia<input type="date" min={futureWeek} value={preview} onChange={event => {
        if (event.target.value >= futureWeek) setPreview(event.target.value)
      }} /></label><button className="button secondary" onClick={() => setPreview(futureWeek)}>Volver a la próxima semana</button></div>
    </details>}
    {restore && <Modal title="¿Restaurar la plantilla original?" onClose={() => setRestore(false)}>
      <p>La plantilla recurrente se restaurará desde la próxima semana. Las excepciones por semana y el historial se conservan.</p>
      <div className="actions"><button className="button secondary" onClick={() => setRestore(false)}>Cancelar</button>
        <button className="button primary" onClick={() => {
          update(previous => restoreOriginalRoutine(previous, futureWeek))
          setRestore(false)
          setSaved('')
          setPreview(futureWeek)
          notify('Plantilla original restaurada.')
        }}>Restaurar desde la próxima semana</button></div>
    </Modal>}
    {draft && <ActivityEditor key={draft.mission?.id ?? draft.study?.id} draft={draft} today={scopeStart} weekMode={weekMode}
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
          for (const mission of templateFor(previous, from, undefined, false)) next = reviseMission(next, from, mission.id, null)
          for (const mission of copy.missions) next = reviseMission(next, from, mission.id, mission)
          return next
        })
        setActivation(false)
        setSaved('')
        notify('Copia activada.')
      }}><label>Fecha de inicio<input name="start" type="date" required min={futureWeek} defaultValue={futureWeek} /></label><button className="button primary">Activar copia</button></form>
    </Modal>}
  </>
}

function ActivityEditor({ draft, today, weekday, savedCopy, weekMode, close, onSave }: {
  draft: Draft; today: string; weekday: number; savedCopy: boolean; weekMode: boolean; close: () => void; onSave: (draft: Draft, effect: Effect) => void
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
    if (study) onSave({ ...draft, mission: undefined, study: { ...study, title } }, { from: mode === 'date' ? date : today })
    else if (mission && stages) onSave({ ...draft, mission: { ...mission, title, stages } }, { from: mode === 'date' ? date : today })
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
              setMission(displayMission({ ...mission!, title: activity.title, description: activity.description,
                category: value as Category, frequency: value === 'habit' ? 'daily' : value === 'relationship' ? 'weekly' : mission!.frequency }))
            }
          }}>
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            {(draft.new && !savedCopy && !weekMode || study) && <option value="academy">Programación · Academy</option>}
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
        <label className="mission-option"><input type="checkbox" disabled={!study && mission?.category === 'leisure'} checked={activity.optional ?? false} onChange={event => {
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
            <label>XP total<input disabled={mission.category === 'leisure' || isScheduledWalk(mission)} type="number" required min="0" max="10000" value={mission.xp} onChange={event =>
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
      {!savedCopy && !weekMode && <label>Aplicar cambios<select value={mode} onChange={event => setMode(event.target.value)}>
        <option value="future">Todas las ocurrencias futuras</option><option value="date">Desde una fecha</option>

      </select></label>}
      {mode === 'date' && <label>Fecha de inicio<input type="date" required min={today} value={date} onChange={event => setDate(event.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className={`button ${draft.removing ? 'danger' : 'primary'}`}>{draft.removing ? 'Quitar actividad' : 'Guardar actividad'}</button>
    </form>
  </Modal>
}
