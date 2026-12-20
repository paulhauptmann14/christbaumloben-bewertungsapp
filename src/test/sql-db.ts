import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

// One PGlite per test file (vitest isolates modules per file) with the real Supabase migrations
// applied, emptied before every test (same pattern as src/test/db.ts). The roles Supabase provides
// out of the box are created here, not in the migration, plus a stub of storage.buckets. PGlite already ships gen_random_uuid().
const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations')

const migrationFiles = () => readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()

/** A new PGlite with the Supabase roles and the Storage stand-in, no migrations yet. */
async function bareDb(): Promise<PGlite> {
  const client = new PGlite()
  await client.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin;')
  // PGlite has no Supabase Storage: a minimal stand-in for the one table the migrations write to (the bucket)
  await client.exec(`
    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
  `)
  return client
}

/** Applies one migration file (by name) to the database. */
export async function applyMigration(db: PGlite, file: string): Promise<void> {
  await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
}

/**
 * A separate PGlite with only the migrations sorted before `file` applied – for tests of what a migration
 * does to data that existed before it (apply it afterwards with applyMigration). Slow: use sparingly.
 */
export async function sqlDbBefore(file: string): Promise<PGlite> {
  const files = migrationFiles()
  if (!files.includes(file)) throw new Error(`Unknown migration ${file}`)
  const client = await bareDb()
  for (const f of files.filter((f) => f < file)) await applyMigration(client, f)
  return client
}

let instance: Promise<{ client: PGlite; truncate: string | null }> | undefined

function migrated() {
  instance ??= (async () => {
    const client = await bareDb()
    for (const file of migrationFiles()) await applyMigration(client, file)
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
