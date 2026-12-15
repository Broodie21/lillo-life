import type { HabitRecord } from './habits'
import type { XpAward } from './experience'
import { missionAwardKey } from './experience'
import type { PlanningRecord, Routine, StudyNode, Task } from './planning'
import { displayMission, isDailyMovement, isScheduledWalk, isSleepCheckbox } from './lifestyle'
import type { MovementType, SleepData } from './lifestyle'
import type { CareSetting, CareSlot, HomeGroup } from './homePlan'

export type Frequency = 'daily' | 'weekly' | 'scheduled'
export const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const
export type Category = 'movement' | 'focus' | 'wellness' | 'habit' | 'relationship' | 'errands' | 'leisure' | 'development' | 'recovery' | 'care'
export type Stage = { id: string; label: string }
export type Mission = {
  id: string
  title: string
  description: string
  frequency: Frequency
  // Monday is 0. Stored daily and weekly missions do not need this field.
  weekdays?: number[]
  optional?: boolean
  time?: string
  minutes?: number
  category: Category
  xp: number
  stages: Stage[]
}

export type Activity = {
  id: string
  missionId: string
  title: string
  stageId: string
  stage: string
  week: string
  period: string
  frequency: Frequency
  xp: number
  at: string
  category?: Category
}

export type State = {
  version: 1
  weeks: Record<string, Mission[]>
  activity: Activity[]
  archivedActivity?: Activity[]
  routine?: Routine
  tasks?: Task[]
  academy?: StudyNode[]
  records?: PlanningRecord[]
  content?: string[]
  habitRecords?: Record<string, Record<string, HabitRecord>>
  habitSchedules?: Record<string, number[]>
  xpLedger?: Record<string, XpAward>
  movementTypes?: Record<string, MovementType>
  sleep?: SleepData
  care?: Partial<Record<CareSlot, CareSetting>>
  homeLabels?: Partial<Record<HomeGroup, string>>
}

export const id = () => globalThis.crypto?.randomUUID?.() ??
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('')

export function dateKey(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-')
}

export function parseDate(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

export function addDays(date: Date, days: number) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

export function weekdayIndex(date: Date) {
  return (date.getDay() + 6) % 7
}

export function weekKey(date: Date) {
  return dateKey(addDays(date, -weekdayIndex(date)))
}

export function missionsOnDate(missions: Mission[], day: string) {
  const weekday = weekdayIndex(parseDate(day))
  return missions.filter(mission => mission.frequency === 'daily' ||
    (mission.frequency === 'scheduled' && mission.weekdays?.includes(weekday)))
}

export const dateLabel = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-CL', options).format(date)

export function weekLabel(key: string) {
  const monday = parseDate(key)
  const sunday = addDays(monday, 6)
  return `${dateLabel(monday, { day: 'numeric', month: 'short' })} – ${dateLabel(sunday, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

export const categories: Record<Category, string> = {
  movement: 'Movimiento',
  focus: 'Enfoque',
  wellness: 'Bienestar',
  habit: 'Hábitos',
  relationship: 'Relaciones',
  errands: 'Asuntos personales',
  leisure: 'Gaming & Free Time',
  development: 'Desarrollo personal',
  recovery: 'Descanso y recuperación',
  care: 'Cuidado personal',
}

const starter: Mission[] = [
  { id: 'move', title: 'MOVIMIENTO DIARIO', description: 'Elige la actividad física que hiciste hoy.', frequency: 'daily', category: 'movement', xp: 60, stages: ['Calienta 5 minutos', 'Haz 20–30 minutos de actividad física', 'Estira para cerrar'].map((label, index) => ({ id: `move-${index}`, label })) },
]

export function retiredMission(mission: Pick<Mission, 'id' | 'title'>) {
  const title = mission.title.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(?: \(copia\))+$/, '')
  return ['focus', 'wind-down'].includes(mission.id) || ['modo enfoque', 'pausa para ti', 'organiza tu semana'].includes(title)
}

function activePlan(missions: Mission[]) {
  const active = missions.filter(mission => !retiredMission(mission) && !isSleepCheckbox(mission))
  const movement = active.find(mission => mission.id === 'move') ?? active.find(isDailyMovement)
  return active.filter(mission => !isDailyMovement(mission) || mission === movement).map(displayMission)
}

export function routineTemplate(state: State, week: string) {
  const revisions = state.routine?.revisions ?? {}
  const revision = Object.keys(revisions).filter(key => key <= week).sort().at(-1)
  if (revision) return activePlan(revisions[revision])
  const latest = Object.keys(state.weeks).filter(key => key <= week).sort().at(-1)
  return latest ? activePlan(state.weeks[latest]) : starter
}

export function missionsFor(state: State, week: string) {
  return activePlan(state.routine?.overrides[week] ?? state.weeks[week] ?? routineTemplate(state, week))
}

export function templateFor(state: State, date: string, base = routineTemplate(state, weekKey(parseDate(date))), includeTemporary = true) {
  const missions = new Map(base.map(mission => [mission.id, mission]))
  const changes = state.routine?.changes ?? []
  const active = includeTemporary ? [...changes.filter(change => !change.until), ...changes.filter(change => !!change.until)] : changes.filter(change => !change.until)
  for (const change of active) {
    if (change.from > date || (change.until && change.until < date)) continue
    if (change.mission) missions.set(change.id, change.mission)
    else missions.delete(change.id)
  }
  return activePlan([...missions.values()])
}

export function occurrenceKey(missionId: string, period: string) {
  return `${period}:${missionId}`
}

export function datedMissions(state: State, period: string, flexible = false, reference = period) {
  const week = weekKey(parseDate(period))
  const base = missionsFor(state, week)
  const candidates = new Map(templateFor(state, reference, base).map(mission => [mission.id, mission]))
  const saved = state.routine?.instances ?? {}
  for (const entry of state.activity) {
    if (entry.period !== period || entry.week !== week) continue
    const mission = saved[occurrenceKey(entry.missionId, period)] ?? base.find(item => item.id === entry.missionId && item.frequency === entry.frequency)
    if (mission && !retiredMission(mission)) candidates.set(mission.id, mission)
  }
  const missions = activePlan([...candidates.values()])
  return flexible ? missions.filter(mission => mission.frequency === 'weekly')
    : orderedDay(state, missionsOnDate(missions, period), period)
}

export function orderedDay(state: State, missions: Mission[], day: string) {
  const index = weekdayIndex(parseDate(day))
  const order = state.routine?.orders?.filter(rule => rule.day === index && rule.from <= day && (!rule.until || rule.until >= day)).at(-1)?.ids ?? []
  const rank = new Map(order.map((key, index) => [key, index]))
  return [...missions].sort((first, second) => (rank.get(first.id) ?? Infinity) - (rank.get(second.id) ?? Infinity))
}

export function cloneMission(mission: Mission, title = mission.title): Mission {
  return {
    ...mission, title, id: id(),
    ...(mission.weekdays && { weekdays: [...mission.weekdays] }),
    stages: mission.stages.map(stage => ({ ...stage, id: id() })),
  }
}

export function stageXp(mission: Mission, index: number) {
  return Math.floor(mission.xp / mission.stages.length) + Number(index < mission.xp % mission.stages.length)
}

export function isOccurrence(entry: Activity, mission: Mission, week: string, period: string) {
  return entry.missionId === mission.id && entry.frequency === mission.frequency &&
    entry.week === week && entry.period === period
}

export function toggleStage(state: State, mission: Mission, stage: Stage, index: number, week: string, period: string): State {
  if (retiredMission(mission) || isSleepCheckbox(mission) || isScheduledWalk(mission)) return state
  const occurrence = state.activity.filter(entry => isOccurrence(entry, mission, week, period))
  const existing = occurrence.find(entry => entry.stageId === stage.id)
  if (existing && (mission.category === 'habit' || existing.category === 'habit')) return state
  if (existing) {
    const activity = state.activity.filter(entry => entry.id !== existing.id).map(entry =>
      mission.frequency === 'scheduled' && entry.xp > 0 && isOccurrence(entry, mission, week, period)
        ? { ...entry, xp: 0 }
        : entry)
    return { ...state, activity, archivedActivity: [...(state.archivedActivity ?? []), existing] }
  }
  const routine = state.routine ?? { overrides: {}, revisions: {}, templates: [] }
  const key = occurrenceKey(mission.id, period)
  const instances = { ...routine.instances, [key]: routine.instances?.[key] ?? mission }
  const completesOccurrence = mission.stages.every(item =>
    item.id === stage.id || occurrence.some(entry => entry.stageId === item.id))
  const alreadyRewardedWalk = isDailyMovement(mission) && state.activity.some(entry =>
    entry.period === period && isScheduledWalk({ id: entry.missionId, title: entry.title }) && entry.xp > 0)
  const rewarded = !!state.xpLedger?.[missionAwardKey(mission.id, period, mission.frequency, stage.id)]
  const xp = mission.category === 'leisure' || alreadyRewardedWalk || rewarded ? 0 : mission.frequency === 'scheduled'
    ? (completesOccurrence && !occurrence.some(entry => entry.xp > 0) ? mission.xp : 0)
    : stageXp(mission, index)
  return { ...state, routine: { ...routine, instances }, activity: [...state.activity, {
    id: id(), missionId: mission.id, title: mission.title, stageId: stage.id,
    stage: stage.label, week, period, frequency: mission.frequency,
    xp, category: mission.category, at: new Date().toISOString(),
  }] }
}
