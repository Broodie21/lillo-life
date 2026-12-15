import type { State } from './domain'

export type XpAward = { title: string; date: string; points: number; at: string }

export function missionAwardKey(missionId: string, period: string, frequency: string, stageId: string) {
  return JSON.stringify(['mission', missionId, period, frequency, frequency === 'scheduled' ? null : stageId])
}

function activityAwards(state: State, includeAcademy: boolean) {
  const rows: [string, XpAward][] = state.activity.filter(entry => entry.xp > 0).map(entry => {
    const key = missionAwardKey(entry.missionId, entry.period, entry.frequency, entry.stageId)
    return [key, { title: entry.title, date: entry.period, points: entry.xp, at: entry.at }]
  })
  for (const record of state.records ?? []) {
    if (record.xp > 0 && (includeAcademy || record.system !== 'academy')) rows.push([JSON.stringify([record.system, record.itemId, record.occurrence]),
      { title: record.title, date: record.date, points: record.xp, at: record.at }])
  }
  return rows
}

export function rememberExperience(before: State | null, state: State): State {
  const ledger = { ...state.xpLedger, ...before?.xpLedger }
  if (!state.xpLedger || before) {
    for (const [key, award] of activityAwards(state, !state.xpLedger)) {
      if (ledger[key]) continue
      ledger[key] = award
    }
  }
  return { ...state, xpLedger: ledger }
}
