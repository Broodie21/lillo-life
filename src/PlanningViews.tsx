import { useState } from 'react'
import type { FormEvent } from 'react'
import { Archive, CalendarDays, Check, ChevronDown, ChevronUp, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { addDays, categories, dateKey, dateLabel, id, parseDate, weekKey, weekLabel } from './domain'
import { homeGroups } from './homePlan'
import type { State, Stage } from './domain'
import Modal from './Modal'
import { softwareProgramId, softwareTitle } from './curriculum'
import { studyRuleFor, studySeriesId } from './weeklyTemplate'
import {
  branch, calendarEntries, children, completeItem, findRecord, isArchived, newStudyNode, newTask,
  nodeLabels, priorities, programFor, saveItem, studyProgress, systemLabels, taskDates,
} from './planning'
import type { CalendarEntry, StudyNode, System, Task } from './planning'

type Update = (transform: (state: State) => State) => void
type Ask = (title: string, detail: string, action: () => void) => void
type Target = { itemId: string; occurrence?: string; date?: string; time?: string; minutes?: number; description?: string }
const allCategories = { ...categories, study: 'Estudio', driving: 'Conducción' }

export function CalendarView({ state, week, open }: {
  state: State; week: string; open: (entry: CalendarEntry) => void
}) {
  const [system, setSystem] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const entries = calendarEntries(state, week).filter(entry =>
    (!system || entry.system === system) && (!category || category === entry.category) &&
    (!status || entry.done === (status === 'done')))
  const flexible = entries.filter(entry => entry.system === 'routine' && entry.detail?.startsWith('Flexible'))
  const days = Array.from({ length: 7 }, (_, index) => dateKey(addDays(parseDate(week), index)))
  function renderEntry(entry: CalendarEntry) {
    return <button key={entry.key} className={`calendar-entry source-${entry.system}`} onClick={() => open(entry)}>
      <span><strong>{entry.title}</strong><small>{entry.time && entry.time + ' · '}{entry.minutes ? entry.minutes + ' min · ' : ''}{systemLabels[entry.system]}{entry.detail && ' · ' + entry.detail}</small></span>
      <span className="entry-status">{entry.done ? <><Check size={15} /> Completada</> : 'Pendiente'}</span>
    </button>
  }
  return <>
    <div className="filters">
      <label>Sistema<select value={system} onChange={event => setSystem(event.target.value)}><option value="">Todos los sistemas</option>{Object.entries(systemLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Categoría<select value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas las categorías</option>{Object.entries(allCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Estado<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos los estados</option><option value="pending">Pendientes</option><option value="done">Completadas</option></select></label>
    </div>
    {flexible.length > 0 && <section className="calendar-day"><h2>Durante la semana</h2>{flexible.map(renderEntry)}</section>}
    {days.map(day => {
      const items = entries.filter(entry => entry.date === day && !flexible.includes(entry))
      return <section key={day} className="calendar-day"><h2>{dateLabel(parseDate(day), { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
        {items.length ? items.map(renderEntry) : <p className="editor-note">Sin actividades.</p>}
      </section>
    })}
  </>
}

function Heading({ title, action, onClick }: { title: string; action: string; onClick: () => void }) {
  return <div className="page-heading editor-heading"><h1>{title}</h1><button className="button primary" onClick={onClick}><Plus size={17} /> {action}</button></div>
}

export function TaskView({ state, today, target, update, notify, clear, ask, dashboard = false }: {
  state: State; today: string; target: Target | null; update: Update; notify: (message: string) => void; clear: () => void; ask?: Ask; dashboard?: boolean
}) {
  const tasks = state.tasks ?? []
  const [draft, setDraft] = useState<Task | null>(null)
  const [detail, setDetail] = useState<Target | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const active = target ?? detail
  const task = tasks.find(item => item.id === active?.itemId)
  function close() { setDetail(null); clear() }
  function save(task: Task) {
    update(previous => ({ ...previous, tasks: saveItem(previous.tasks ?? [], task) }))
  }
  function row(task: Task) {
    const oneOff = task.repeat === 'none'
    const next = oneOff ? undefined : taskDates(task, today, dateKey(addDays(parseDate(today), 7)))
      .filter(slot => !findRecord(state, 'task', task.id, slot.key))
      .sort((first, second) => first.date.localeCompare(second.date))[0]
    const done = oneOff && findRecord(state, 'task', task.id, 'once')
    return <article className="mission editor-row source-task" key={task.id}>
      <span className="mission-icon focus"><CalendarDays size={19} /></span>
      <div className="mission-copy"><h3>{task.title}</h3><p>{done ? 'Completada' : task.repeat === 'weekly' ? 'Cada semana' : task.repeat === 'daily' ? 'Cada día' : 'Fecha fija'} · {next?.date ?? task.date} · Prioridad {priorities[task.priority].toLowerCase()}</p></div>
      <button className="button secondary" onClick={() => setDetail({ itemId: task.id,
        occurrence: oneOff ? 'once' : next?.key ?? task.date, date: next?.date ?? task.date })}>Abrir</button>
    </article>
  }
  return <>
    {dashboard ? <div className="actions home-add"><button className="button primary" onClick={() => setDraft(newTask(today))}><Plus size={17} /> Nueva actividad</button></div> : <>
    <Heading title="Tareas con fecha" action="Nueva tarea" onClick={() => setDraft(newTask(today))} />
    <div className="mission-list">{tasks.filter(item => !item.archived).map(row)}</div>
    {!tasks.some(item => !item.archived) && <p className="empty">Las tareas con fecha aparecerán aquí.</p>}
    {tasks.some(item => item.archived) && <details className="study-node" open={showArchived} onToggle={event => setShowArchived(event.currentTarget.open)}><summary>Archivadas</summary>
      <div className="mission-list">{tasks.filter(item => item.archived).map(row)}</div>
    </details>}</>}
    {active && task && !draft && <TaskDetails task={task} target={active} state={state} update={update} save={save}
      duplicate={() => {
        setDraft({ ...task, id: id(), title: task.title + ' (copia)', archived: false, moves: {}, checks: {},
          stages: task.stages.map(stage => ({ ...stage, id: id() })) })
        close()
      }}
      remove={ask && (() => {
        close()
        ask('¿Eliminar esta actividad?', 'La actividad y su programación se quitarán del plan. Sus registros completados se conservan.', () =>
          update(previous => ({ ...previous, tasks: previous.tasks?.filter(item => item.id !== task.id) })))
      })}
      edit={() => { setDraft(task); close() }} close={close} />}
    {active && !task && <Modal title="Registro de tarea" onClose={close}><p>La tarea original ya no está disponible. Su registro se conserva en History.</p></Modal>}
    {draft && <Modal title={tasks.some(item => item.id === draft.id) ? 'Editar tarea' : 'Nueva tarea'} onClose={() => setDraft(null)}>
      <TaskForm task={draft} dashboard={dashboard} repeatLocked={state.records?.some(record => record.system === 'task' && record.itemId === draft.id)}
        onSave={item => { save(item); setDraft(null); notify('Tarea guardada.') }} />
    </Modal>}
  </>
}

function TaskForm({ task, dashboard, repeatLocked, onSave }: {
  task: Task; dashboard: boolean; repeatLocked?: boolean; onSave: (task: Task) => void
}) {
  const [form, setForm] = useState(task)
  function submit(event: FormEvent) {
    event.preventDefault()
    const name = form.title.trim()
    if (!name || form.stages.some(stage => !stage.label.trim())) return
    onSave({ ...form, xp: form.category === 'leisure' ? 0 : form.xp, title: name, stages: form.stages.map(stage => ({ ...stage, label: stage.label.trim() })) })
  }
  return <form className="mission-form" onSubmit={submit}>
    <label>Nombre<input required pattern=".*\S.*" value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
    <div className="planning-fields">
      <label>Fecha<input type="date" required value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label>
      <label>Hora<input type="time" value={form.time} onChange={event => setForm({ ...form, time: event.target.value })} /></label>
      <label>Duración en minutos<input type="number" min="0" max="1440" value={form.minutes ?? ''} onChange={event =>
        setForm({ ...form, minutes: event.target.value === '' ? undefined : event.target.valueAsNumber })} /></label>
      <label>Prioridad<select value={form.priority} onChange={event => setForm({ ...form, priority: event.target.value as Task['priority'] })}>{Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    </div>
    <label>Descripción<textarea rows={2} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
    <label>Categoría<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value as Task['category'] })}>
      {Object.entries({ ...categories, movement: homeGroups.fitness, leisure: homeGroups.leisure }).filter(([key]) => key !== 'care').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <details className="study-node"><summary>Repetición, XP y notas</summary>
      <div className="planning-fields">
        <label>Repetición<select disabled={repeatLocked} value={form.repeat} onChange={event => setForm({ ...form, repeat: event.target.value as Task['repeat'] })}><option value="none">Una vez</option><option value="daily">Cada día</option><option value="weekly">Cada semana</option></select></label>

        <label>XP<input type="number" min="0" max="10000" required value={form.xp} onChange={event => setForm({ ...form, xp: Number(event.target.value) })} /></label>
      </div>
      <label>Notas<textarea rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
    </details>
    <fieldset><legend>Subtareas</legend>{form.stages.map((stage, index) => <div className="stage-input" key={stage.id}>
      <input aria-label={`Subtarea ${index + 1}`} required pattern=".*\S.*" value={stage.label} onChange={event => setForm({ ...form, stages: saveItem(form.stages, { ...stage, label: event.target.value }) })} />
      <button type="button" className="icon-button danger" aria-label={`Quitar subtarea ${index + 1}`} onClick={() => setForm({ ...form, stages: form.stages.filter(item => item.id !== stage.id) })}><Trash2 size={16} /></button>
    </div>)}
      <button type="button" className="button secondary" onClick={() => setForm({ ...form, stages: [...form.stages, { id: id(), label: '' }] })}><Plus size={16} /> Agregar subtarea</button>
    </fieldset>
    <button className="button primary">{dashboard ? 'Guardar actividad' : 'Guardar tarea'}</button>
  </form>
}

function TaskDetails({ task, target, state, update, save, edit, close, remove, duplicate }: {
  task: Task; target: Target; state: State; update: Update; save: (task: Task) => void; edit: () => void; close: () => void; remove?: () => void; duplicate: () => void
}) {
  const occurrence = target.occurrence ?? 'once'
  const slot = task.moves[occurrence] ?? { date: occurrence === 'once' ? task.date : (target.date ?? occurrence), time: task.time }
  const done = findRecord(state, 'task', task.id, occurrence)
  const checked = task.checks[occurrence] ?? []
  const [reschedule, setReschedule] = useState(false)
  const [date, setDate] = useState(slot.date)
  const [time, setTime] = useState(slot.time)
  function check(stage: Stage) {
    update(previous => {
      const latestTask = previous.tasks?.find(item => item.id === task.id)
      if (!latestTask || findRecord(previous, 'task', task.id, occurrence)) return previous
      const selected = latestTask.checks[occurrence] ?? []
      const next = selected.includes(stage.id) ? selected.filter(key => key !== stage.id) : [...selected, stage.id]
      return { ...previous, tasks: saveItem(previous.tasks ?? [], { ...latestTask, checks: { ...latestTask.checks, [occurrence]: next } }) }
    })
  }
  return <Modal title={task.title} onClose={close}>
    <p>{done?.date ?? slot.date}{slot.time && ' · ' + slot.time} · Prioridad {priorities[task.priority].toLowerCase()} · {done?.xp ?? task.xp} XP{task.minutes ? ` · ${task.minutes} min` : ''}</p>
    {task.description && <p>{task.description}</p>}
    {task.notes && <p className="preserve-lines">{task.notes}</p>}
    {task.stages.map(stage => <label className="stage" key={stage.id}><input type="checkbox" disabled={!!done || task.archived} checked={checked.includes(stage.id)} onChange={() => check(stage)} /><span>{stage.label}</span></label>)}
    {done && <p role="status">Completada</p>}
    {!task.archived && <div className="actions">
      {!done && <button className="button primary" disabled={!task.stages.every(stage => checked.includes(stage.id))} onClick={() => update(previous => completeItem(previous, {
        system: 'task', itemId: task.id, occurrence, title: task.title, date: slot.date, time: slot.time,
        category: task.category, xp: task.category === 'leisure' ? 0 : task.xp, minutes: 0,
      }))}><Check size={16} /> Completar tarea</button>}
      {!done && <button className="button secondary" onClick={() => setReschedule(value => !value)}>Reprogramar</button>}
      <button className="button secondary" onClick={edit}><Pencil size={16} /> Editar tarea</button>
    </div>}
    {reschedule && !done && !task.archived && <form className="mission-form" onSubmit={event => {
      event.preventDefault()
      save(occurrence === 'once' ? { ...task, date, time } : { ...task, moves: { ...task.moves, [occurrence]: { date, time } } })
      setReschedule(false)
    }}><div className="planning-fields"><label>Nueva fecha<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>Nueva hora<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label></div>
      <button className="button primary">Guardar nueva fecha</button>
    </form>}
    <div className="actions"><button className="button secondary" onClick={() => { save({ ...task, archived: !task.archived }); close() }}><Archive size={16} /> {task.archived ? 'Desarchivar tarea' : 'Quitar del plan (archivar)'}</button>
      <button className="button secondary" onClick={duplicate}><Copy size={16} /> Duplicar</button>
      {remove && <button className="button danger" onClick={remove}><Trash2 size={16} /> Eliminar actividad</button>}</div>
  </Modal>
}

function nodePath(nodes: StudyNode[], node: StudyNode) {
  const labels = [node.title]
  const visited = new Set([node.id])
  let parent = nodes.find(item => item.id === node.parentId)
  while (parent && !visited.has(parent.id)) {
    labels.unshift(parent.title)
    visited.add(parent.id)
    const parentId = parent.parentId
    parent = nodes.find(item => item.id === parentId)
  }
  return labels.join(' / ')
}

function AcademyOverview({ state, today, open, openUnit, openPractice }: {
  state: State; today: string; open: (entry: CalendarEntry) => void; openUnit: (unit: StudyNode) => void
  openPractice: (node: StudyNode) => void
}) {
  const nodes = state.academy ?? []
  const program = nodes.find(item => item.kind === 'program' && !item.archived &&
    (item.id === softwareProgramId || item.title.localeCompare(softwareTitle, 'es', { sensitivity: 'base' }) === 0))
  const ids = program ? new Set(branch(nodes, program.id)) : new Set<string>()
  const units = nodes.filter(item => item.kind === 'week' && ids.has(item.id))
  const current = units.find(unit => studyProgress(state, unit).status !== 'Aprobada')
  const [week, setWeek] = useState(() => weekKey(parseDate(today)))
  const agenda = calendarEntries(state, week).filter(entry => entry.system === 'academy' && entry.category !== 'driving')
  const progress = current ? studyProgress(state, current) : null
  return <>
    {current && progress && <section className="mission source-academy academy-current">
      <p className="schedule-label">Unidad actual · {progress.status}</p>
      <div className="section-heading"><h2>{current.title}</h2>
        <button className="button secondary" onClick={() => openUnit(current)}>Ver unidad</button></div>
      <p>{progress.planned} min previstos · {progress.minutes} min realizados</p>
      <p>{progress.checked} de {progress.total} actividades prácticas y evaluaciones completadas</p>
      {progress.total > 0 && <progress aria-label="Avance de la unidad actual" value={progress.checked} max={progress.total} />}
    </section>}
    {!current && units.length > 0 && <p className="mission">Currículo completado · {units.length} unidades</p>}
    <section>
      <div className="section-heading"><div><h2>Sesiones de la semana</h2><p>{weekLabel(week)}</p></div>
        <div className="row-actions">
          <button className="icon-button" aria-label="Semana de estudio anterior" onClick={() => setWeek(dateKey(addDays(parseDate(week), -7)))}>‹</button>
          <button className="icon-button" aria-label="Semana de estudio siguiente" onClick={() => setWeek(dateKey(addDays(parseDate(week), 7)))}>›</button>
        </div>
      </div>
      {agenda.length ? <div className="mission-list">{agenda.map(entry => {
        const tasks = nodes.filter(node => node.parentId === entry.itemId)
        const themes = tasks.filter(node => node.kind === 'topic').map(node => node.title)
        const practice = tasks.filter(node => ['exercise', 'assignment', 'evaluation'].includes(node.kind))
        const record = findRecord(state, 'academy', entry.itemId, entry.occurrence ?? 'session')
        return <article className="mission source-academy academy-session" key={entry.key}>
          <div className="section-heading"><div><h3>{entry.title}</h3><p>
            {dateLabel(parseDate(entry.date), { weekday: 'long', day: 'numeric', month: 'short' })}
            {entry.time && ' · ' + entry.time} · {entry.minutes ?? 0} min previstos · {record?.minutes ?? 0} min realizados
          </p></div><button className="button secondary" onClick={() => open(entry)}>{entry.done ? 'Ver registro' : 'Registrar sesión'}</button></div>
          {themes.length > 0 && <p>{themes.join(' · ')}</p>}
          {practice.length > 0 && <ul className="academy-practice">{practice.map(item => {
            const done = findRecord(state, 'academy', item.id, item.kind)
            return <li key={item.id}><span>{done ? '✓ ' : ''}{nodeLabels[item.kind]} · {item.title}</span>
              <button className="button secondary" onClick={() => openPractice(item)}>{done ? 'Ver' : 'Registrar'}</button></li>
          })}</ul>}
        </article>
      })}</div> : <p className="empty">No hay sesiones académicas en esta semana. Puedes agendarlas en Mi semana.</p>}
    </section>
  </>
}

export function AcademyView({ state, today, target, clear, update, ask, notify, dialogOnly = false }: {
  state: State; today: string; target: Target | null; clear: () => void; update: Update; ask: Ask; notify: (message: string) => void; dialogOnly?: boolean
}) {
  const nodes = state.academy ?? []
  const [academyMode, setAcademyMode] = useState<'study' | 'driving'>('study')
  const [programId, setProgramId] = useState<string | null>(null)
  const [draft, setDraft] = useState<StudyNode | null>(null)
  const [weeklyTarget, setWeeklyTarget] = useState<CalendarEntry | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const program = nodes.find(node => node.id === programId && node.kind === 'program')
  const selected = target ?? weeklyTarget
  const targeted = nodes.find(node => node.id === selected?.itemId)
  const driving = (node: StudyNode) => (nodePath(nodes, node).split(' / ')[0] === 'Conducción')
  function close() { setDraft(null); setWeeklyTarget(null); clear() }
  function openUnit(unit: StudyNode) {
    const parents: string[] = [unit.id]
    let cursor = unit.parentId
    while (cursor && !parents.includes(cursor)) {
      parents.push(cursor)
      cursor = nodes.find(node => node.id === cursor)?.parentId ?? null
    }
    setExpanded(parents)
    setProgramId(programFor(nodes, unit) ?? null)
  }
  const programs = nodes.filter(node => node.kind === 'program' && (driving(node) === (academyMode === 'driving')))

  function save(node: StudyNode) {
    update(previous => ({ ...previous, academy: saveItem(previous.academy ?? [], node) }))
  }

  function openEditor(node: StudyNode) {
    setDraft(node)
    clear()
  }

  function duplicate(existing: StudyNode) {
    const ids = new Map(branch(nodes, existing.id).map(key => [key, id()]))
    const copies = nodes.filter(node => ids.has(node.id)).map(node => ({
      ...node, id: ids.get(node.id)!,
      parentId: node.parentId ? ids.get(node.parentId)! : null,
      title: node.id === existing.id ? node.title + ' (copia)' : node.title, archived: false,
    }))
    update(previous => ({ ...previous, academy: [...(previous.academy ?? []), ...copies] }))
    setProgramId(ids.get(existing.id)!)
    notify('Programa duplicado.')
  }

  function remove(node: StudyNode) {
    ask(`¿Eliminar «${node.title}»?`, 'Se quitará del plan junto con su contenido. El historial de estudio se conservará.', () => {
      update(previous => {
        const all = previous.academy ?? []
        const removed = new Set(branch(all, node.id))
        return { ...previous, academy: all.filter(item => !removed.has(item.id)) }
      })
      setDraft(null)
      clear()
    })
  }

  function reorder(node: StudyNode, step: number) {
    update(previous => {
      const all = [...(previous.academy ?? [])]
      const siblings = all.filter(item => item.parentId === node.parentId)
      const neighbor = siblings[siblings.findIndex(item => item.id === node.id) + step]
      if (!neighbor) return previous
      const first = all.findIndex(item => item.id === node.id)
      const second = all.findIndex(item => item.id === neighbor.id)
      all[first] = neighbor
      all[second] = node
      return { ...previous, academy: all }
    })
  }

  function renderProgram(item: StudyNode) {
    const programNodes = new Set(branch(nodes, item.id))
    const history = (state.records ?? []).filter(entry => entry.system === 'academy' &&
      (entry.programId ? entry.programId === item.id : programNodes.has(entry.itemId)))
    const minutes = history.reduce((sum, record) => sum + record.minutes, 0)
    return <article className="mission editor-row source-academy" key={item.id}>
      <div className="mission-copy"><h3>{item.title}</h3><p>{item.description || `${minutes} min registrados`}</p></div>
      <button className="button secondary" onClick={() => setProgramId(item.id)}>Abrir programa</button>
    </article>
  }

  function renderNode(node: StudyNode, index: number, siblings: StudyNode[]) {
    const content = nodes.filter(item => item.parentId === node.id)
    const done = findRecord(state, 'academy', node.id, node.kind)
    const progress = node.kind === 'week' ? studyProgress(state, node) : null
    const canExpand = !!children[node.kind].length
    return <div className="study-node" key={node.id}>
      <div className="study-row">
        {canExpand && <button className="icon-button" aria-label={`Ver contenido de ${node.title}`} aria-expanded={expanded.includes(node.id)}
          onClick={() => setExpanded(keys => keys.includes(node.id) ? keys.filter(key => key !== node.id) : [...keys, node.id])}><ChevronDown size={17} /></button>}
        <div className="mission-copy"><h3>{node.title}</h3><p>{nodeLabels[node.kind]}{done ? ' · Completada' : node.date ? ' · ' + dateLabel(parseDate(node.date), { weekday: 'short', day: 'numeric', month: 'short' }) : ''}{node.repeatWeekly && ' · Cada semana'}</p></div>
        <button className="icon-button" aria-label={`Editar ${node.title}`} onClick={() => openEditor(node)}><Pencil size={16} /></button>
      </div>
      {progress && <div className="study-progress">
        <p>{progress.status} · {progress.minutes} de {progress.planned} min registrados</p>
        {progress.total > 0 && <progress aria-label={`Práctica y evaluación de ${node.title}`} value={progress.checked} max={progress.total} />}
      </div>}
      {canExpand && expanded.includes(node.id) && <div className="study-children">
        {content.map(renderNode)}
        <div className="actions">{children[node.kind].map(kind => <button className="button secondary" key={kind} onClick={() => openEditor(newStudyNode(kind, node.id))}>
          <Plus size={15} /> {nodeLabels[kind]}
        </button>)}</div>
        {siblings.length > 1 && <div className="actions reorder"><button className="icon-button" disabled={!index} aria-label={`Subir ${node.title}`} onClick={() => reorder(node, -1)}><ChevronUp size={16} /></button>
          <button className="icon-button" disabled={index === siblings.length - 1} aria-label={`Bajar ${node.title}`} onClick={() => reorder(node, 1)}><ChevronDown size={16} /></button></div>}
      </div>}
    </div>
  }

  const datedOccurrence = targeted?.repeatWeekly && selected?.occurrence && selected.occurrence !== 'session'
    ? selected.occurrence : null
  const editor = draft ?? (datedOccurrence || !targeted ? null : {
    ...targeted, date: selected?.date ?? targeted.date, time: selected?.time ?? targeted.time,
    minutes: selected?.minutes ?? targeted.minutes,
  })
  const existing = editor && nodes.some(node => node.id === editor.id)
  const completed = editor ? findRecord(state, 'academy', editor.id, editor.kind) : undefined
  return <>
    {!dialogOnly && <><Heading title={academyMode === 'driving' ? 'Driving Academy' : 'Academy'} action="Nuevo programa" onClick={() => openEditor(newStudyNode('program', null))} />
    <div className="actions"><button className="button secondary" aria-pressed={academyMode === 'study'} onClick={() => { setAcademyMode('study'); setProgramId(null) }}>Estudio</button>
      <button className="button secondary" aria-pressed={academyMode === 'driving'} onClick={() => { setAcademyMode('driving'); setProgramId(null) }}>Conducción</button></div>
    {program ? <>
      <button className="button secondary" onClick={() => setProgramId(null)}>Todos los programas</button>
      <div className="section-heading"><div><h2>{program.title}</h2><p>{program.description}</p></div>
        <button className="button secondary" onClick={() => openEditor(program)}><Pencil size={16} /> Editar programa</button>
      </div>
      <div className="study-tree">{nodes.filter(node => node.parentId === program.id).map(renderNode)}</div>
      <div className="actions">
        <button className="button primary" onClick={() => openEditor(newStudyNode('month', program.id))}><Plus size={17} /> Añadir mes</button>
        <button className="button secondary" onClick={() => duplicate(program)}><Copy size={16} /> Duplicar programa</button>
        <button className="button secondary" onClick={() => save({ ...program, archived: !program.archived })}><Archive size={16} /> {program.archived ? 'Desarchivar programa' : 'Archivar programa'}</button>
      </div>
    </> : <>
      {academyMode === 'study' && <AcademyOverview state={state} today={today} open={setWeeklyTarget} openUnit={openUnit} openPractice={openEditor} />}
      <div className="section-heading"><h2>Programas</h2></div>
      <div className="mission-list">{programs.filter(node => !node.archived).map(renderProgram)}</div>
      {!programs.some(node => !node.archived) && <p className="empty">Crea un programa para organizar tu estudio.</p>}
      {programs.some(node => node.archived) && <details className="study-node"><summary>Programas archivados</summary>{programs.filter(node => node.archived).map(renderProgram)}</details>}
    </>}
    </>}
    {editor && <Modal title={existing ? `Editar ${nodeLabels[editor.kind].toLowerCase()}` : `Añadir ${nodeLabels[editor.kind].toLowerCase()}`} onClose={close}>
      {selected?.description && selected.description !== editor.description && <p>{selected.description}</p>}
      <StudyForm key={editor.id} node={editor} nodes={nodes} completed={completed} today={today}
        schedule={!dialogOnly && (!!target || driving(editor))} recordOnly={dialogOnly || !!weeklyTarget} driving={driving(editor)} onSave={(node, actual) => {
        const complete = actual !== null
        update(previous => {
          const original = previous.academy?.find(item => item.id === node.id)
          const series = original && studySeriesId(original)
          const rule = series && original && !original.scheduleException ? studyRuleFor(previous, series, original.date) : undefined
          const planned = selected?.minutes ?? rule?.minutes ?? node.minutes
          const keepOriginal = original && (weeklyTarget || (target && complete && node.date === target.date && node.time === target.time))
          const saved = keepOriginal ? original : original?.kind === 'session' && (original.date !== node.date || original.time !== node.time || original.minutes !== node.minutes)
            ? { ...node, scheduleException: true } : node
          const next = { ...previous, academy: saveItem(previous.academy ?? [], saved) }
          return complete ? completeItem(next, {
            system: 'academy', itemId: node.id, occurrence: node.kind, title: node.title,
            date: node.date || today, time: node.time, xp: node.xp, minutes: actual,
            plannedMinutes: node.kind === 'session' ? planned : undefined,
            programId: programFor(next.academy, node), scheduled: !!node.date,
          }) : next
        })
        if (node.kind === 'program') setProgramId(node.id)
        if (node.parentId) setExpanded(ids => ids.includes(node.parentId!) ? ids : [...ids, node.parentId!])
        close()
        notify(complete ? 'Estudio registrado.' : 'Plan de estudio guardado.')
      }} />
      {existing && !weeklyTarget && !dialogOnly && <div className="actions"><button className="button danger" onClick={() => remove(editor)}><Trash2 size={16} /> Eliminar del plan</button></div>}
    </Modal>}
    {targeted && datedOccurrence && <StudyOccurrenceForm key={targeted.id + datedOccurrence} node={targeted}
      occurrence={datedOccurrence} target={selected!} nodes={nodes} state={state} close={close} update={update} notify={notify} />}
    {target && !targeted && <Modal title="Registro de estudio" onClose={clear}><p>La actividad original ya no está disponible. Su registro se conserva en History.</p></Modal>}
  </>
}

function StudyForm({ node, nodes, completed, today, schedule, recordOnly, driving, onSave }: {
  node: StudyNode; nodes: StudyNode[]; completed?: NonNullable<State['records']>[number]; today: string;
  schedule: boolean; recordOnly: boolean; driving: boolean; onSave: (node: StudyNode, actual: number | null) => void
}) {
  const [form, setForm] = useState(node)
  const [actual, setActual] = useState(completed?.minutes ?? node.minutes)
  const canComplete = !children[node.kind].length || node.kind === 'session'
  const excluded = new Set(branch(nodes, node.id))
  const parents = nodes.filter(item => children[item.kind].includes(node.kind) && !excluded.has(item.id))
  return <form className="mission-form" onSubmit={event => {
    event.preventDefault()
    const title = form.title.trim()
    if (!title) return
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    onSave({ ...form, title }, submitter?.value === 'complete' ? node.kind === 'session' ? actual : 0 : null)
  }}>
    {recordOnly ? <p>{form.title} · {completed?.plannedMinutes ?? form.minutes} min previstos</p> : <>
    <label>Nombre<input required pattern=".*\S.*" value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
    <label>Descripción<textarea rows={2} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
    {parents.length > 0 && <label>Ubicación<select required value={form.parentId ?? ''} onChange={event => setForm({ ...form, parentId: event.target.value })}>
      {parents.map(parent => <option key={parent.id} value={parent.id}>{nodePath(nodes, parent)}</option>)}
    </select></label>}
    {schedule && node.kind === 'week' && <label>Inicio de semana<input type="date" value={form.date}
      onChange={event => setForm({ ...form, date: event.target.value })} /></label>}
    {node.repeatWeekly && <p className="editor-note">Registra cada asistencia y sus notas desde el calendario.</p>}
    {node.kind === 'session' && !schedule && <p className="editor-note">Fecha y hora en <a href="#weekly">Mi semana</a>.</p>}
    {node.kind === 'session' && <div className="planning-fields">
      {schedule && <><label>Fecha<input type="date" value={form.date} onChange={event => setForm({ ...form, date: event.target.value })} /></label>
      <label>Hora<input type="time" value={form.time} onChange={event => setForm({ ...form, time: event.target.value })} /></label></>}
      <label>Minutos previstos<input type="number" required min="0" max="100000" value={form.minutes} onChange={event => setForm({ ...form, minutes: Number(event.target.value) })} /></label>
    </div>}
    {driving && <details className="study-node"><summary>Notas de conducción</summary>
      <label>Notas<textarea rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
    </details>}</>}
    {node.kind === 'session' && !node.repeatWeekly && !completed && <label>Minutos realizados<input type="number" required min="0" max="100000" value={actual} onChange={event => setActual(Number(event.target.value))} /></label>}
    {completed && <p role="status">Completada · {completed.date} · {completed.minutes} min · {completed.xp} XP</p>}
    <div className="actions">{!recordOnly && <button className="button primary">Guardar</button>}
      {canComplete && !node.repeatWeekly && !completed && !isArchived(nodes, form) && <button className="button secondary" value="complete"><Check size={16} /> Completar y registrar{!form.date && ` · ${today}`}</button>}
    </div>
  </form>
}

function StudyOccurrenceForm({ node, occurrence, target, nodes, state, close, update, notify }: {
  node: StudyNode; occurrence: string; target: Target; nodes: StudyNode[]; state: State;
  close: () => void; update: Update; notify: (message: string) => void
}) {
  const saved = node.moves?.[occurrence]
  const completed = findRecord(state, 'academy', node.id, occurrence)
  const [date, setDate] = useState(saved?.date ?? target.date ?? occurrence)
  const [time, setTime] = useState(saved?.time ?? target.time ?? node.time)
  const [minutes, setMinutes] = useState(saved?.minutes ?? target.minutes ?? node.minutes)
  const [notes, setNotes] = useState(saved?.notes ?? '')
  const [topics, setTopics] = useState(saved?.topics ?? [])
  const subjects = nodes.filter(item => item.parentId === node.id && item.kind === 'topic')
  function submit(event: FormEvent) {
    event.preventDefault()
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const complete = button?.value === 'complete'
    update(previous => {
      const current = previous.academy?.find(item => item.id === node.id)
      if (!current || findRecord(previous, 'academy', node.id, occurrence)) return previous
      const next = { ...previous, academy: saveItem(previous.academy ?? [], {
        ...current, moves: { ...current.moves, [occurrence]: { date, time, minutes, notes, topics } },
      }) }
      return complete ? completeItem(next, {
        system: 'academy', itemId: node.id, occurrence, title: node.title, date, time, minutes,
        xp: node.xp, plannedMinutes: target.minutes ?? node.minutes, programId: programFor(nodes, node), scheduled: true, notes: notes.trim(),
        topics: subjects.filter(item => topics.includes(item.id)).map(item => item.title),
      }) : next
    })
    close()
    notify(complete ? 'Sesión registrada.' : 'Sesión actualizada.')
  }
  return <Modal title={node.title} onClose={close}>
    {completed ? <>
      <p>Completada · {completed.date}{completed.time && ' · ' + completed.time} · {completed.minutes} min</p>
      {completed.topics?.length ? <p>{completed.topics.join(' · ')}</p> : null}
      {completed.notes && <p className="preserve-lines">{completed.notes}</p>}
    </> : <form className="mission-form" onSubmit={submit}>
      <p>{target.description ?? node.description}</p>
      <div className="planning-fields">
        <label>Fecha<input required type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>Hora<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
        <label>Minutos registrados<input required type="number" min="0" max="100000" value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></label>
      </div>
      <fieldset><legend>Temas estudiados</legend>{subjects.map(item => <label className="mission-option" key={item.id}>
        <input type="checkbox" checked={topics.includes(item.id)} onChange={event => setTopics(event.target.checked
          ? [...topics, item.id] : topics.filter(key => key !== item.id))} />{item.title}
      </label>)}</fieldset>
      {nodePath(nodes, node).startsWith('Conducción /') && <label>Notas de la sesión<textarea rows={3} value={notes} onChange={event => setNotes(event.target.value)} /></label>}
      <div className="actions"><button className="button primary">Guardar fecha y notas</button>
        <button className="button secondary" value="complete"><Check size={16} /> Registrar sesión realizada</button></div>
    </form>}
  </Modal>
}
