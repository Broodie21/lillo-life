import { z } from 'zod'
import { addDays, dateKey, id, datedMissions, parseDate, isOccurrence } from './domain'
import type { State } from './domain'
import { isDailyMovement, isScheduledWalk } from './lifestyle'
import { drivingProgramId, drivingTitle } from './curriculum'
import { dayOfWeek, studyRuleFor, studySeriesId } from './weeklyTemplate'

const date = z.iso.date()
const time = z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)])
const text = z.string()
const xp = z.number().int().min(0).max(10000)
const category = z.enum(['movement', 'focus', 'wellness', 'habit', 'relationship', 'errands', 'leisure', 'development', 'recovery', 'care'])
const frequency = z.enum(['daily', 'weekly', 'scheduled'])
const stage = z.object({ id: text, label: text })
const mission = z.object({
  id: text, title: text, description: text, frequency, category, xp,
  stages: z.array(stage).min(1), optional: z.boolean().optional(), time: time.optional(), minutes: z.number().int().min(0).max(1440).optional(), weekdays: z.array(z.number().int().min(0).max(6)).optional(),
})
const task = z.object({
  id: text, title: text, description: text, notes: text, date, time, minutes: z.number().int().min(0).max(1440).optional(),
  category, priority: z.enum(['low', 'normal', 'high']), xp,
  repeat: z.enum(['none', 'daily', 'weekly']), archived: z.boolean(),
  stages: z.array(stage),
  moves: z.record(text, z.object({ date, time })),
  checks: z.record(text, z.array(text)),
})

export const nodeLabels = {
  program: 'Programa', month: 'Mes', module: 'Módulo / asignatura', unit: 'Unidad',
  week: 'Semana', session: 'Sesión', topic: 'Tema', exercise: 'Ejercicio',
  assignment: 'Trabajo práctico', evaluation: 'Evaluación',
} as const

const kind = z.enum(['program', 'month', 'module', 'unit', 'week', 'session', 'topic', 'exercise', 'assignment', 'evaluation'])
const studyNode = z.object({
  id: text, parentId: text.nullable(), kind, title: text, description: text, notes: text, resources: text,
  date: z.union([date, z.literal('')]), time, minutes: z.number().int().min(0).max(100000),
  xp, archived: z.boolean(),
  repeatWeekly: z.boolean().optional(),
  scheduleException: z.boolean().optional(),
  moves: z.record(text, z.object({ date, time, minutes: z.number().int().min(0).max(100000).optional(), notes: text.optional(), topics: z.array(text).optional() })).optional(),
})

const record = z.object({
  id: text, system: z.enum(['task', 'academy']), itemId: text, occurrence: text,
  title: text, date, at: text, xp, minutes: z.number().int().min(0),
  plannedMinutes: z.number().int().min(0).optional(), time: time.optional(), category: category.optional(), programId: text.optional(), scheduled: z.boolean().optional(), notes: text.optional(), topics: z.array(text).optional(),
})

const routine = z.object({
  overrides: z.record(date, z.array(mission)),
  original: z.array(mission).optional(),
  dayLabels: z.array(z.string().max(55)).length(7).optional(),
  revisions: z.record(date, z.array(mission)),
  templates: z.array(z.object({ id: text, title: text, missions: z.array(mission) })),
  changes: z.array(z.object({ from: date, until: date.optional(), id: text, mission: mission.nullable() })).optional(),
  instances: z.record(text, mission).optional(),
  orders: z.array(z.object({ from: date, until: date.optional(), day: z.number().int().min(0).max(6), ids: z.array(text) })).optional(),
  studyRules: z.array(z.object({ from: date, until: date.optional(), id: text, day: z.number().int().min(0).max(6),
    title: text, description: text, time, minutes: z.number().int().min(0).max(1440),
    optional: z.boolean(), removed: z.boolean().optional(),
  })).optional(),
})

export const routineImportSchema = z.object({
  format: z.literal('lillo-weekly-routine-v1'),
  missions: z.array(mission).min(1).max(200),
  dayLabels: z.array(z.string().max(55)).length(7).optional(),
  driving: z.array(studyNode).max(60).optional(),
}).refine(value => new Set(value.missions.map(item => item.id)).size === value.missions.length &&
  new Set((value.driving ?? []).map(item => item.id)).size === (value.driving ?? []).length)

const careSetting = z.object({
  title: z.string().min(1).max(100), reminder: time, status: z.enum(['active', 'paused', 'archived']),
})

const activityEntry = z.object({
  id: text, missionId: text, title: text, stageId: text, stage: text,
  week: date, period: date, frequency, xp, at: text, category: category.optional(),
})

export const backupSchema = z.object({
  version: z.literal(1),
  weeks: z.record(date, z.array(mission)),
  activity: z.array(activityEntry),
  archivedActivity: z.array(activityEntry).optional(),
  routine: routine.optional(),
  tasks: z.array(task).optional(),
  academy: z.array(studyNode).optional(),
  records: z.array(record).optional(),
  content: z.array(text).optional(),
  habitRecords: z.record(text, z.record(date, z.object({
    status: z.enum(['done','missed','rest','unplanned','pending']), reason: text, note: text,
  }))).optional(),
  habitSchedules: z.record(text, z.array(z.number().int().min(0).max(6))).optional(),
  xpLedger: z.record(text, z.object({ title: text, date, at: text, points: xp })).optional(),
  care: z.object({ morning: careSetting.optional(), afternoon: careSetting.optional() }).optional(),
  homeLabels: z.object({ development: text.optional(), fitness: text.optional(), leisure: text.optional(), recovery: text.optional() }).optional(),
  movementTypes: z.record(date, z.enum(['walking', 'gym', 'cycling', 'mobility', 'other'])).optional(),
  sleep: z.object({
    schedule: z.object({ routine: time, sleep: time, wake: time }),
    logs: z.record(date, z.object({ startedAt: z.iso.datetime(), wokeAt: z.iso.datetime() })),
  }).optional(),
})

export type Routine = z.infer<typeof routine>
export type Task = z.infer<typeof task>
export type StudyNode = z.infer<typeof studyNode>
export type PlanningRecord = z.infer<typeof record>
export type System = 'routine' | PlanningRecord['system']

export const systemLabels: Record<System, string> = { routine: 'Rutina semanal', task: 'Tareas con fecha', academy: 'Academy' }
export const priorities = { low: 'Baja', normal: 'Normal', high: 'Alta' } as const

export const children: Record<StudyNode['kind'], StudyNode['kind'][]> = {
  program: ['month'], month: ['module', 'week'], module: ['unit', 'week'], unit: ['week', 'session'],
  week: ['session'], session: ['topic', 'exercise', 'assignment', 'evaluation'],
  topic: [], exercise: [], assignment: [], evaluation: [],
}

export const freshRoutine = (): Routine => ({ overrides: {}, revisions: {}, templates: [] })

export function newTask(date: string): Task {
  return { id: id(), title: '', description: '', notes: '', date, time: '', xp: 0,
    category: 'focus', priority: 'normal', repeat: 'none', archived: false, stages: [], moves: {}, checks: {} }
}

export function newStudyNode(nodeKind: StudyNode['kind'], parentId: string | null): StudyNode {
  return { id: id(), kind: nodeKind, parentId, title: '', description: '', notes: '', resources: '',
    date: '', time: '', minutes: 0, xp: 0, archived: false }
}

export function saveItem<T extends { id: string }>(items: T[], item: T) {
  return items.some(entry => entry.id === item.id)
    ? items.map(entry => entry.id === item.id ? item : entry)
    : [...items, item]
}

export function branch(nodes: StudyNode[], parentId: string): string[] {
  const found = new Set([parentId])
  const queue = [parentId]
  for (const current of queue) {
    for (const child of nodes) {
      if (child.parentId === current && !found.has(child.id)) {
        found.add(child.id)
        queue.push(child.id)
      }
    }
  }
  return queue
}

export function isArchived(nodes: StudyNode[], node: StudyNode) {
  const visited = new Set<string>()
  let current: StudyNode | undefined = node
  while (current && !visited.has(current.id)) {
    if (current.archived) return true
    visited.add(current.id)
    const parentId: string | null = current.parentId
    current = nodes.find(item => item.id === parentId)
  }
  return false
}

export function programFor(nodes: StudyNode[], node: StudyNode) {
  const visited = new Set<string>()
  let current: StudyNode | undefined = node
  while (current && !visited.has(current.id)) {
    if (current.kind === 'program') return current.id
    visited.add(current.id)
    const parentId: string | null = current.parentId
    current = nodes.find(item => item.id === parentId)
  }
}

export function findRecord(state: State, system: PlanningRecord['system'], itemId: string, occurrence: string) {
  return state.records?.find(item => item.system === system && item.itemId === itemId && item.occurrence === occurrence)
}

export function completeItem(state: State, entry: Omit<PlanningRecord, 'id' | 'at'>): State {
  if (findRecord(state, entry.system, entry.itemId, entry.occurrence)) return state
  return { ...state, records: [...(state.records ?? []), { ...entry, id: id(), at: new Date().toISOString() }] }
}

function calendarDayNumber(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return Date.UTC(year, month - 1, date) / 86400000
}

function weeklyDates(start: string, time: string, moves: Record<string, { date: string; time: string }>, first: string, last: string, interval = 7) {
  if (!start) return []
  const occurrences = new Map<string, { date: string; time: string }>()
  const offset = Math.max(0, Math.ceil((calendarDayNumber(first) - calendarDayNumber(start)) / interval) * interval)
  for (let day = addDays(parseDate(start), offset); dateKey(day) <= last; day = addDays(day, interval)) {
    const key = dateKey(day)
    occurrences.set(key, { date: key, time })
  }
  for (const occurrence of Object.keys(moves)) occurrences.set(occurrence, moves[occurrence])
  return [...occurrences].flatMap(([key, slot]) => slot.date >= first && slot.date <= last ? [{ key, ...slot }] : [])
}

export function taskDates(task: Task, first: string, last: string) {
  if (task.repeat !== 'none') return weeklyDates(task.date, task.time, task.moves, first, last, task.repeat === 'daily' ? 1 : 7)
  return task.date >= first && task.date <= last ? [{ key: 'once', date: task.date, time: task.time }] : []
}

export function studyDates(node: StudyNode, first: string, last: string) {
  if (node.repeatWeekly) return weeklyDates(node.date, node.time, node.moves ?? {}, first, last)
  return node.date >= first && node.date <= last ? [{ key: 'session', date: node.date, time: node.time }] : []
}

export function studyProgress(state: State, week: StudyNode) {
  const nodes = state.academy ?? []
  const ids = new Set(branch(nodes, week.id))
  const completed = (state.records ?? []).filter(entry => entry.system === 'academy' && ids.has(entry.itemId))
  const required = nodes.filter(node => ids.has(node.id) && ['exercise', 'assignment', 'evaluation'].includes(node.kind))
  const checked = required.filter(node => completed.some(entry => entry.itemId === node.id)).length
  const passed = required.some(node => node.kind === 'assignment') && required.some(node => node.kind === 'evaluation') &&
    checked === required.length
  return {
    checked, total: required.length,
    minutes: completed.reduce((sum, record) => sum + record.minutes, 0),
    planned: nodes.filter(node => node.kind === 'session' && ids.has(node.id)).reduce((sum, node) => {
      const record = completed.find(entry => entry.itemId === node.id && entry.occurrence === 'session')
      const series = studySeriesId(node)
      const rule = !record && series && !node.scheduleException ? studyRuleFor(state, series, node.date) : undefined
      return sum + (record?.plannedMinutes ?? rule?.minutes ?? node.minutes)
    }, 0),
    status: passed ? 'Aprobada' : completed.length ? 'En progreso' : 'Pendiente',
  }
}

export type CalendarEntry = {
  key: string; itemId: string; title: string; date: string; time: string; system: System
  category: string; done: boolean; detail?: string; occurrence?: string; minutes?: number; studyRule?: string; description?: string
}

export function calendarEntries(state: State, week: string): CalendarEntry[] {
  const last = dateKey(addDays(parseDate(week), 6))
  const today = dateKey(new Date())
  const weeklyReference = today < week ? week : today > last ? last : today
  const entries: CalendarEntry[] = []
  function collect(day: string, flexible: boolean) {
    const missions = datedMissions(state, day, flexible, flexible ? weeklyReference : day)
    for (const mission of missions) {
      entries.push({
        key: mission.id + day + Number(flexible), itemId: mission.id, title: mission.title, date: day, time: mission.time ?? '', minutes: mission.minutes,
        system: 'routine', category: mission.category,
        done: isScheduledWalk(mission)
          ? state.activity.some(entry => entry.period === day && isScheduledWalk({ id: entry.missionId, title: entry.title })) ||
            missions.some(item => isDailyMovement(item) && item.stages.every(stage => state.activity.some(entry =>
              isOccurrence(entry, item, week, day) && entry.stageId === stage.id)))
          : mission.stages.every(stage => state.activity.some(entry =>
            isOccurrence(entry, mission, week, day) && entry.stageId === stage.id)),
        detail: flexible ? 'Flexible · cualquier día de esta semana' : isScheduledWalk(mission) ? 'Cuenta como movimiento diario' : mission.optional ? 'Opcional' : undefined,
      })
    }
  }
  collect(week, true)
  for (let index = 0; index < 7; index++) collect(dateKey(addDays(parseDate(week), index)), false)
  for (const task of state.tasks ?? []) {
    if (task.archived) continue
    for (const slot of taskDates(task, week, last)) {
      if (findRecord(state, 'task', task.id, slot.key)) continue
      entries.push({ ...slot, key: task.id + slot.key, itemId: task.id, title: task.title, minutes: task.minutes,
        system: 'task', category: task.category, done: false, occurrence: slot.key, detail: 'Prioridad ' + priorities[task.priority].toLowerCase() })
    }
  }
  const nodes = state.academy ?? []
  function studyCategory(node: StudyNode) {
    const programId = programFor(nodes, node)
    const program = nodes.find(item => item.id === programId)
    return programId === drivingProgramId ||
      program?.title.localeCompare(drivingTitle, 'es', { sensitivity: 'base' }) === 0 ? 'driving' : 'study'
  }
  for (const node of nodes) {
    if (node.kind !== 'session' || isArchived(nodes, node)) continue
    for (const slot of studyDates(node, week, last)) {
      if (findRecord(state, 'academy', node.id, slot.key)) continue
      const series = studySeriesId(node)
      const exception = node.scheduleException || !!node.moves?.[slot.key]
      const rule = series && !exception ? studyRuleFor(state, series, slot.date) : undefined
      if (rule?.removed) continue
      const date = rule ? dayOfWeek(slot.date, rule.day) : slot.date
      const title = rule && rule.title !== 'Programación' ? rule.title : node.title
      entries.push({ key: node.id + slot.key, itemId: node.id, title, date, time: rule?.time ?? slot.time,
        minutes: rule?.minutes ?? node.minutes, studyRule: series, description: rule?.description,
        occurrence: slot.key, system: 'academy', category: studyCategory(node), done: false,
        detail: rule?.optional ? 'Opcional' : undefined })
    }
  }
  for (const entry of state.records ?? []) {
    const task = state.tasks?.find(item => item.id === entry.itemId)
    const session = entry.system === 'academy' ? nodes.find(node => node.id === entry.itemId && node.kind === 'session') : undefined
    if (entry.system === 'academy' && !session && entry.occurrence !== 'session' && !entry.occurrence.match(/^\d{4}-\d{2}-\d{2}$/)) continue
    const day = entry.scheduled === false ? '' : entry.date
    if (day < week || day > last) continue
    const category = session ? studyCategory(session) : entry.programId === drivingProgramId ? 'driving' : 'study'
    entries.push({ key: entry.id, itemId: entry.itemId, title: entry.title,
      date: day, time: entry.time ?? '', minutes: entry.plannedMinutes ?? session?.minutes ?? task?.minutes,
      system: entry.system, category: entry.system === 'academy' ? category : entry.category ?? task?.category ?? 'focus',
      done: true, occurrence: entry.occurrence })
  }
  return entries.sort((first, second) => {
    const byDate = first.date.localeCompare(second.date)
    if (byDate) return byDate
    const weekday = (parseDate(first.date).getDay() + 6) % 7
    const ids = state.routine?.orders?.filter(rule => rule.day === weekday && rule.from <= first.date && (!rule.until || rule.until >= first.date)).at(-1)?.ids ?? []
    const rank = (entry: CalendarEntry) => {
      const index = ids.indexOf(entry.studyRule ?? entry.itemId)
      return index < 0 ? ids.length : index
    }
    return rank(first) - rank(second) || first.time.localeCompare(second.time)
  })
}
