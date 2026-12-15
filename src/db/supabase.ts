import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseConfig } from '@/lib/env'
import type { Database } from './database.types'

export type Sb = SupabaseClient<Database>

// One client per process, also in production: the bundler can put this module into several server chunks
// (pages and route handlers), each with its own module instance. In development it survives hot reloads.
const globalForSb = globalThis as unknown as { supabaseClient?: Sb }

/** Server-side client with the secret key (role service_role). Never import this from a Client Component. */
export function getSupabase(): Sb {
  if (!globalForSb.supabaseClient) {
    const { url, secretKey } = getSupabaseConfig()
    globalForSb.supabaseClient = createClient<Database>(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return globalForSb.supabaseClient
}
