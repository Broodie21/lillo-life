import { templateFor } from './domain'
import type { Mission, State } from './domain'
import { reviseMission } from './weeklyTemplate'

export const careSlots = ['morning', 'afternoon'] as const
export type CareSlot = typeof careSlots[number]
export type CareSetting = { title: string; reminder: string; status: 'active' | 'paused' | 'archived' }

export function migratePersonalCareHabits(state: State, today: string): State {
  if (state.content?.includes('personal-care-habits-v1')) return state
  let next = state
  for (const slot of careSlots) {
    const setting = state.care?.[slot]
    if (!setting || setting.status !== 'active') continue
    const period = slot === 'morning' ? 'mañana' : 'tarde'
    const defaultTitles = [`cuidado diario (${period})`]
    const title = setting.title.trim().toLowerCase()
    if (!setting.reminder && (defaultTitles.includes(title) || (title.startsWith('darle remedio a ') && title.endsWith(`(${period})`)))) continue
    const prior = state.activity.find(entry => entry.category === 'care' && entry.missionId.endsWith('daily-care-' + slot))
    const id = prior?.missionId ?? 'custom-care-habit-' + slot
    if (templateFor(next, today).some(mission =>
      mission.id === id || mission.title.trim().toLowerCase() === setting.title.trim().toLowerCase())) continue
    next = reviseMission(next, today, id, {
      id, title: setting.title, description: '', category: 'habit', frequency: 'daily',
      optional: true, xp: 0, stages: [{ id: prior?.stageId ?? 'recorded', label: 'Completar cuidado personal' }],
    })
  }
  return { ...next, content: [...(next.content ?? []), 'personal-care-habits-v1'] }
}

export const homeGroups = {
  development: 'Desarrollo personal',
  fitness: 'Actividad física y aire libre',
  leisure: 'Tiempo libre',
  recovery: 'Descanso y recuperación',
} as const

export type HomeGroup = keyof typeof homeGroups

export function installHomePlan(state: State, today: string): State {
  state = migratePersonalCareHabits(state, today)
  if (state.content?.includes('home-plan-v1')) return state
  const bedtime: Mission = {
    id: 'home-early-bedtime', title: 'Acostarme temprano', description: 'Registra si te acostaste a la hora que te propusiste.',
    category: 'recovery', frequency: 'daily', optional: true, xp: 0,
    stages: [{ id: 'early-bedtime-done', label: 'Me acosté temprano' }],
  }
  const exists = templateFor(state, today).some(item => item.id === bedtime.id ||
    /^(acostarme temprano|acostarse temprano|ir a la cama temprano|go to bed early)$/i.test(item.title.trim()))
  const next = exists ? state : reviseMission(state, today, bedtime.id, bedtime)
  return { ...next, content: [...(state.content ?? []), 'home-plan-v1'] }
}
