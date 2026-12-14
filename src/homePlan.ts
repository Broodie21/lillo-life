import { templateFor } from './domain'
import type { Activity, Mission, State } from './domain'
import { careSlotForTitle } from './lifestyle'
import { reviseMission } from './weeklyTemplate'

export const careSlots = ['morning', 'afternoon'] as const
export type CareSlot = typeof careSlots[number]
export type CareSetting = { title: string; reminder: string; status: 'active' | 'paused' | 'archived' }

export const defaultCare: Record<CareSlot, CareSetting> = {
  morning: { title: 'Cuidado diario (mañana)', reminder: '', status: 'active' },
  afternoon: { title: 'Cuidado diario (tarde)', reminder: '', status: 'active' },
}

export const careMissionId = (slot: CareSlot) => 'daily-care-' + slot

export function careRecorded(entry: Activity, slot: CareSlot, day: string) {
  return entry.period === day && ((entry.category === 'care' && entry.missionId.endsWith('daily-care-' + slot)) || entry.missionId === careMissionId(slot) || careSlotForTitle(entry.title) === slot)
}

export const homeGroups = {
  development: 'Desarrollo personal',
  fitness: 'Actividad física y aire libre',
  leisure: 'Tiempo libre',
  recovery: 'Descanso y recuperación',
} as const

export type HomeGroup = keyof typeof homeGroups

export function installHomePlan(state: State, today: string): State {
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
