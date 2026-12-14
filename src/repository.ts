import type { State } from './domain'
import { backupSchema } from './planning'

// UI persistence goes through this contract so a future Supabase adapter
// can load and save asynchronously without moving storage logic into views.
export interface ProgressRepository {
  load(): Promise<State | null>
  save(state: State): Promise<void>
}

export const localRepository: ProgressRepository = {
  async load() {
    const raw = localStorage.getItem('lillo-life:v1')
    if (!raw) return null
    return readBackup(raw)
  },
  async save(state) {
    localStorage.setItem('lillo-life:v1', JSON.stringify(state))
  },
}

export function readBackup(raw: string): State {
  return backupSchema.parse(JSON.parse(raw))
}
