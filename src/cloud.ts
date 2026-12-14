import { createClient } from '@supabase/supabase-js'
import { backupSchema } from './planning'
import type { State } from './domain'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

function isProjectUrl(value: string | undefined) {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && /^[a-z\d-]+\.supabase\.co$/.test(parsed.hostname) &&
      parsed.pathname === '/' && !parsed.search && !parsed.hash && !parsed.username && !parsed.password && !parsed.port
  } catch {
    return false
  }
}

export const cloud = isProjectUrl(url) && key?.startsWith('sb_publishable_')
  ? createClient(url, key, { auth: { flowType: 'pkce' } })
  : null

export type CloudBackup = { id: string; created_at: string }

export async function listCloudBackups(): Promise<CloudBackup[]> {
  if (!cloud) return []
  const { data, error } = await cloud.from('lillo_backups')
    .select('id, created_at').order('created_at', { ascending: false }).limit(25)
  if (error) throw error
  return data
}

export async function createCloudBackup(state: State) {
  if (!cloud) throw new Error('Supabase sin configurar')
  const { error } = await cloud.from('lillo_backups').insert({ snapshot: backupSchema.parse(state) })
  if (error) throw error
}

export async function loadCloudBackup(id: string): Promise<State> {
  if (!cloud) throw new Error('Supabase sin configurar')
  const { data, error } = await cloud.from('lillo_backups').select('snapshot').eq('id', id).single()
  if (error) throw error
  return backupSchema.parse(data.snapshot)
}
