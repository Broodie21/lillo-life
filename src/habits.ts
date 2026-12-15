import { addDays, dateKey, datedMissions, isOccurrence, parseDate, weekKey } from './domain'
import type { State } from './domain'

export const habitStatuses = {
  done: 'Cumplido', missed: 'No cumplido', rest: 'Descanso', unplanned: 'No planificado', pending: 'Pendiente',
} as const
export type HabitStatus = keyof typeof habitStatuses
export type HabitRecord = { status: HabitStatus; reason: string; note: string }
export type Habit = { id: string; title: string; kind: 'abstinence' | 'activity'; days: number[] }
const daily = [0, 1, 2, 3, 4, 5, 6]

const initialHabits: Habit[] = [
  { id: 'study-programming', title: 'Estudiar programación', kind: 'activity', days: [0, 3, 6] },
  { id: 'personal-room-service', title: 'Ordenar mi espacio', kind: 'activity', days: daily },
  { id: 'sleep-protocol', title: 'Respetar el horario de sueño', kind: 'activity', days: daily },
  { id: 'move', title: 'Mantener actividad física', kind: 'activity', days: daily },
]

export function isCareHabit(mission: { id: string; title: string }) {
  return /(?:daily-care|care-habit)-(?:morning|afternoon)$/.test(mission.id) ||
    /^darle remedio a .+\((mañana|tarde)\)$/i.test(mission.title.trim())
}

export function availableHabits(state: State, today: string): Habit[] {
  const catalog = new Map(initialHabits.map(habit => [habit.id, habit]))
  for (const mission of datedMissions(state, today)) {
    if (mission.category !== 'habit' || isCareHabit(mission)) continue
    const original = catalog.get(mission.id)
    catalog.set(mission.id, {
      id: mission.id, title: mission.title, kind: original?.kind ?? (/^(no consumir |evitar el consumo |.+ free$|.+ control$|clean\s+mind$)/i.test(mission.title) ? 'abstinence' : 'activity'),
      days: original?.days ?? daily,
    })
  }
  return [...catalog.values()].map(habit => ({ ...habit, days: state.habitSchedules?.[habit.id] ?? habit.days }))
}

export function habitRecord(state: State, habit: Habit, date: string): HabitRecord {
  const explicit = state.habitRecords?.[habit.id]?.[date]
  if (explicit) return explicit
  const week = weekKey(parseDate(date))
  const mission = datedMissions(state, date).find(item => item.id === habit.id)
  const completed = mission?.stages.length && mission.stages.every(stage => state.activity.some(entry =>
    isOccurrence(entry, mission, week, date) && entry.stageId === stage.id))
  const logged = habit.id === 'sleep-protocol' ? !!state.sleep?.logs[date] :
    habit.id === 'study-programming' && state.records?.some(entry =>
      entry.system === 'academy' && entry.date === date && entry.occurrence.startsWith('session') &&
      /^academy-software-|^weekly-study-|^weekly-programming-/.test(entry.itemId))
  const day = (parseDate(date).getDay() + 6) % 7
  return { status: completed || logged ? 'done' : habit.days.includes(day) ? 'pending' : 'unplanned', reason: '', note: '' }
}

export function habitStats(state: State, habit: Habit, today: string) {
  const dates = new Set([...Object.keys(state.habitRecords?.[habit.id] ?? {}),
    ...state.activity.filter(entry => entry.missionId === habit.id).map(entry => entry.period)])
  if (habit.id === 'sleep-protocol') Object.keys(state.sleep?.logs ?? {}).forEach(date => dates.add(date))
  if (habit.id === 'study-programming') (state.records ?? []).forEach(entry => dates.add(entry.date))
  const history = [...dates].filter(date => date <= today).sort().map(date => ({ date, ...habitRecord(state, habit, date) }))
  let current = 0
  let best = 0
  let total = 0
  for (const entry of history) {
    if (entry.status === 'missed') current = 0
    if (entry.status !== 'done') continue
    total++
    best = Math.max(best, ++current)
  }
  const week = weekKey(parseDate(today))
  const weekDone = history.filter(entry => entry.date >= week && entry.status === 'done').length
  return { current, best, total, history, weekDone }
}

export function recentHabitDays(today: string) {
  return Array.from({ length: 7 }, (_, index) => dateKey(addDays(parseDate(today), index - 6)))
}
