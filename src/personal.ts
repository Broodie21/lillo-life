import { addDays, dateKey, parseDate, weekKey } from './domain'
import type { State } from './domain'
import { softwareCurriculum, softwareProgramId, softwareTitle } from './curriculum'

export function installContent(state: State, today: string): State {
  if (state.content?.includes('software-v1')) return state
  const monday = weekKey(parseDate(today))
  const start = today === monday ? monday : dateKey(addDays(parseDate(monday), 7))
  const academy = state.academy ?? []
  const installed = academy.some(node => node.kind === 'program' &&
    (node.id === softwareProgramId || node.title.localeCompare(softwareTitle, 'es', { sensitivity: 'base' }) === 0))
  return { ...state, academy: installed ? academy : [...academy, ...softwareCurriculum(start)],
    content: [...(state.content ?? []), 'software-v1'] }
}
