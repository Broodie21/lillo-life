import { addDays, dateKey, parseDate, retiredMission, routineTemplate, weekdayIndex, weekKey } from './domain'
import type { Mission, State } from './domain'
import type { Routine, StudyNode } from './planning'

export type StudyRule = NonNullable<Routine['studyRules']>[number]
const routine = (state: State): Routine => state.routine ?? { overrides: {}, revisions: {}, templates: [] }

export function reviseMission(state: State, from: string, id: string, mission: Mission | null, until?: string): State {
  if (mission && retiredMission(mission)) return state
  const previous = routine(state)
  const changes = [...(previous.changes ?? []).filter(change => until || change.id !== id || change.from < from),
    { id, from, until, mission }].sort((first, second) => first.from.localeCompare(second.from))
  return { ...state, routine: { ...previous, changes } }
}

export function migrateWeeklyTemplate(state: State, today: string): State {
  state = enableProgrammingContinuation(state)
  if (state.content?.includes('weekly-template-v1')) return state
  const previous = routine(state)
  const week = weekKey(parseDate(today))
  const baseline = routineTemplate(state, week)
  const exists = baseline.some(mission => mission.title.trim().toLowerCase() === 'tiempo personal flexible')
  const flexible: Mission = { id: 'personal-flexible-time', title: 'Tiempo personal flexible', description: '',
    frequency: 'scheduled', weekdays: [1], category: 'wellness', optional: true, xp: 0,
    stages: [{ id: 'personal-flexible-time-stage', label: 'Registrar tiempo personal' }] }
  const clean = (plans: Record<string, Mission[]>) => Object.fromEntries(Object.entries(plans)
    .map(([key, missions]) => [key, missions.filter(mission => !retiredMission(mission))]))
  const revisions = { ...clean(previous.revisions), [week]: baseline }
  return { ...state, weeks: clean(state.weeks), content: [...(state.content ?? []), 'weekly-template-v1'],
    routine: { ...previous, revisions, overrides: clean(previous.overrides),
      templates: previous.templates.map(item => ({ ...item, missions: item.missions.filter(mission => !retiredMission(mission)) })),
      changes: [...(previous.changes ?? []).filter(change => !change.mission || !retiredMission(change.mission)),
        ...(exists ? [] : [{ from: today, id: flexible.id, mission: flexible }])],
    } }
}

function enableProgrammingContinuation(state: State): State {
  if (state.content?.includes('programming-continuation-v1')) return state
  const nodes = state.academy ?? []
  const finalSessions = nodes.filter(node => node.kind === 'session' &&
    /^academy-software-v1-w26-s[123]$/.test(node.id) && node.date)
  const create = (id: string, parentId: string | null, kind: StudyNode['kind'], title: string): StudyNode =>
    ({ id, parentId, kind, title, description: '', notes: '', resources: '', date: '', time: '',
      minutes: 0, xp: 0, archived: false })
  const root = 'weekly-study-program'
  const month = 'weekly-study-month'
  const week = 'weekly-study-week'
  const continuation = finalSessions.length ? [
    create(root, null, 'program', 'Práctica adicional de programación'),
    create(month, root, 'month', 'Sesiones recurrentes'),
    create(week, month, 'week', 'Práctica semanal'),
    ...finalSessions.map(session => ({
      ...create('weekly-programming-continuation-' + session.id.at(-1), week, 'session', 'Programación'),
      date: dateKey(addDays(parseDate(session.date), 7)), minutes: session.minutes,
      repeatWeekly: true, description: 'Bloque recurrente de práctica de programación.',
    })),
  ].filter(node => !nodes.some(existing => existing.id === node.id)) : []
  return { ...state, academy: [...nodes, ...continuation],
    content: [...(state.content ?? []), 'programming-continuation-v1'] }
}

export function reorderDay(state: State, from: string, day: number, ids: string[]): State {
  const previous = routine(state)
  const orders = [...(previous.orders ?? []).filter(rule => rule.day !== day || rule.from < from),
    { from, day, ids }].sort((first, second) => first.from.localeCompare(second.from))
  return { ...state, routine: { ...previous, orders } }
}

export function studySeriesId(node: StudyNode) {
  const software = node.id.match(/^(?:academy-software-v1-w\d+-s|weekly-programming-continuation-)([123])$/)
  if (software) return 'programming-' + software[1]
  if (node.repeatWeekly) return node.id
}

export function reviseStudy(state: State, rule: StudyRule): State {
  const previous = routine(state)
  return { ...state, routine: { ...previous,
    studyRules: [...(previous.studyRules ?? []).filter(item => rule.until || item.id !== rule.id || item.from < rule.from), rule]
      .sort((first, second) => first.from.localeCompare(second.from)),
  } }
}

export function studyRuleFor(state: State, series: string, original: string) {
  return state.routine?.studyRules?.filter(rule => rule.id === series &&
    original >= rule.from && (!rule.until || original <= rule.until) && dayOfWeek(original, rule.day) >= rule.from).at(-1)
}

export function dayOfWeek(date: string, day: number) {
  return dateKey(addDays(parseDate(date), day - weekdayIndex(parseDate(date))))
}
