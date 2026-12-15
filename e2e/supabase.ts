import { loadEnvConfig } from '@next/env'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Next loads .env.local itself for the app server; the test process needs the values for its cleanup helper
loadEnvConfig(process.cwd())

const BUCKET = 'tree-photos'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

let client: SupabaseClient | undefined
function admin(): SupabaseClient {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are needed (.env.local)')
  return (client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }))
}

/** Every object below a folder, recursively (Storage lists one level at a time; folders have no id). */
async function objectsBelow(sb: SupabaseClient, folder: string): Promise<string[]> {
  const found: string[] = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await sb.storage.from(BUCKET).list(folder, { limit: 100, offset })
    if (error) throw new Error(error.message)
    for (const item of data) {
      const path = folder ? `${folder}/${item.name}` : item.name
      if (item.id === null) found.push(...(await objectsBelow(sb, path)))
      else found.push(path)
    }
    if (data.length < 100) return found
  }
}

/**
 * Deletes every test round (name starts with "E2E") with its photos, then the photos of rounds that
 * no longer exist. Rounds of other names are never touched. Returns how many rounds were deleted.
 */
export async function deleteE2eRounds(): Promise<number> {
  const sb = admin()
  const { data: rounds, error } = await sb.from('round').select('id').like('name', 'E2E%')
  if (error) throw new Error(error.message)
  const ids = (rounds ?? []).map((r) => r.id as string)
  if (ids.length > 0) {
    const del = await sb.from('round').delete().in('id', ids)
    if (del.error) throw new Error(del.error.message)
  }

  const { data: top, error: listError } = await sb.storage.from(BUCKET).list('', { limit: 1000 })
  if (listError) throw new Error(listError.message)
  const folders = (top ?? []).filter((e) => e.id === null && UUID.test(e.name)).map((e) => e.name)
  if (folders.length > 0) {
    const { data: alive } = await sb.from('round').select('id').in('id', folders)
    const aliveIds = new Set((alive ?? []).map((r) => r.id as string))
    for (const folder of folders.filter((f) => !aliveIds.has(f))) {
      const objects = await objectsBelow(sb, folder)
      if (objects.length > 0) await sb.storage.from(BUCKET).remove(objects)
    }
  }
  return ids.length
}
