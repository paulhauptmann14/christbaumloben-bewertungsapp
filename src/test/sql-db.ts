import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

// One PGlite per test file (vitest isolates modules per file) with the real Supabase migrations
// applied, emptied before every test (same pattern as src/test/db.ts). The roles Supabase provides
// out of the box are created here, not in the migration. PGlite already ships gen_random_uuid().
const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations')

let instance: Promise<{ client: PGlite; truncate: string | null }> | undefined

function migrated() {
  instance ??= (async () => {
    const client = new PGlite()
    await client.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin;')
    for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
      await client.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
    }
    const { rows } = await client.query<{ name: string }>(
      `select quote_ident(tablename) as name from pg_tables where schemaname = 'public'`,
    )
    const truncate = rows.length ? `truncate ${rows.map((r) => r.name).join(', ')} restart identity cascade` : null
    return { client, truncate }
  })()
  return instance
}

/** Empty in-memory Postgres with all supabase/migrations applied – call per test (in beforeEach). */
export async function createSqlDb(): Promise<PGlite> {
  const { client, truncate } = await migrated()
  // A test that failed mid-transaction must not leave the next one inside it
  if (client.isInTransaction()) await client.exec('rollback')
  if (truncate) await client.exec(truncate)
  return client
}
