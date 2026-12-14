import type { Mission } from './domain'

export const activityTypes = {
  walking: 'Caminata',
  gym: 'Entrenamiento de gimnasio',
  cycling: 'Ciclismo',
  mobility: 'Movilidad',
  other: 'Otra actividad física',
} as const

export type MovementType = keyof typeof activityTypes
export type SleepSchedule = { routine: string; sleep: string; wake: string }
export type SleepRecord = { startedAt: string; wokeAt: string }
export type SleepData = { schedule: SleepSchedule; logs: Record<string, SleepRecord> }

export const defaultSleep: SleepSchedule = { routine: '22:10', sleep: '22:40', wake: '06:40' }

export function plannedSleepMinutes(schedule: SleepSchedule) {
  const total = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number)
    return hours * 60 + minutes
  }
  return (total(schedule.wake) - total(schedule.sleep) + 1440) % 1440
}

export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ')
}

export function isScheduledWalk(mission: Pick<Mission, 'id' | 'title'>) {
  return mission.id === 'personal-street-walk' || /^street walk(?:\s|$)/i.test(mission.title.trim())
}

export function isDailyMovement(mission: Pick<Mission, 'id' | 'title'>) {
  return mission.id === 'move' || /^(activa el cuerpo|movimiento diario)$/i.test(mission.title.trim())
}

export function isSleepCheckbox(mission: Pick<Mission, 'id' | 'title'>) {
  return mission.id === 'personal-sleep' || /^sleep protocol$/i.test(mission.title.trim())
}

export function careSlotForTitle(title: string) {
  const match = title.trim().match(/^darle remedio a .+? \((mañana|tarde)\)$/i)
  return match ? match[1].toLowerCase() === 'mañana' ? 'morning' : 'afternoon' : undefined
}

export function isRecovery(mission: Pick<Mission, 'id' | 'title'>) {
  return /^(personal-(gym-rest|recovery|recovery-walk))$/.test(mission.id) ||
    /^(descanso de gimnasio|día de recuperación|caminata suave de recuperación)$/i.test(mission.title.trim())
}

export function displayMission(mission: Mission): Mission {
  if (isDailyMovement(mission)) {
    return {
      ...mission,
      title: 'MOVIMIENTO DIARIO',
      description: mission.id === 'move' ? 'Elige la actividad física que hiciste hoy.' : mission.description,
      stages: mission.stages.map(stage => stage.id === 'move-1' && stage.label === 'Muévete 20 minutos'
        ? { ...stage, label: 'Haz 20–30 minutos de actividad física' } : stage),
    }
  }
  if (isScheduledWalk(mission) || mission.category === 'leisure') return { ...mission, xp: 0, optional: true }
  return mission
}
