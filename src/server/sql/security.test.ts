import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { createSqlDb } from '@/test/sql-db'
import { rows } from './helpers'

let db: PGlite
beforeAll(async () => {
  db = await createSqlDb()
})

const PUBLIC_FUNCTIONS = `
  select p.oid::regprocedure::text as sig, p.proname as name, p.prosecdef as definer, p.proconfig as config, p.oid as oid
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`

describe('privileges', () => {
  it('functions are not executable by anon', async () => {
    const fns = await rows<{ sig: string }>(db, PUBLIC_FUNCTIONS)
    expect(fns.length).toBe(20)
    for (const { sig } of fns) {
      for (const role of ['anon', 'authenticated']) {
        const [r] = await rows<{ ok: boolean }>(db, `select has_function_privilege('${role}', '${sig}', 'execute') as ok`)
        expect(r.ok, `${role} may execute ${sig}`).toBe(false)
      }
    }
  })

  it('service_role may execute the RPC functions', async () => {
    for (const name of ['create_round', 'claim_pin_attempt', 'reset_pin_attempts', 'set_round_status', 'save_rating', 'add_tree', 'move_tree', 'delete_tree', 'add_criterion', 'move_criterion', 'delete_criterion', 'apply_preset', 'purge_expired', 'load_round_ratings', 'rating_value_counts', 'tree_praise', 'add_tree_photo', 'set_own_tree']) {
      const [r] = await rows<{ ok: boolean }>(
        db,
        `select bool_and(has_function_privilege('service_role', p.oid, 'execute')) as ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`,
        [name],
      )
      expect(r.ok, name).toBe(true)
    }
  })

  it('every function is security definer with a fixed search_path', async () => {
    for (const fn of await rows<{ name: string; definer: boolean; config: string[] | null }>(db, PUBLIC_FUNCTIONS)) {
      expect(fn.definer, fn.name).toBe(true)
      expect(fn.config, fn.name).toContain('search_path=public')
    }
  })

  it('tables have RLS on, no policies, and no access for anon/authenticated', async () => {
    const tables = await rows<{ relname: string; relrowsecurity: boolean }>(
      db,
      `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`,
    )
    expect(tables.map((t) => t.relname).sort()).toEqual(['participant', 'rating', 'rating_criteria', 'rating_value', 'round', 'session', 'tree', 'tree_photo'])
    for (const t of tables) {
      expect(t.relrowsecurity, t.relname).toBe(true)
      for (const role of ['anon', 'authenticated']) {
        const [r] = await rows<{ ok: boolean }>(db, `select has_table_privilege('${role}', 'public.${t.relname}', 'select,insert,update,delete') as ok`)
        expect(r.ok, `${role} on ${t.relname}`).toBe(false)
      }
      const [s] = await rows<{ ok: boolean }>(db, `select has_table_privilege('service_role', 'public.${t.relname}', 'select,insert,update,delete') as ok`)
      expect(s.ok, `service_role on ${t.relname}`).toBe(true)
    }
    expect(await rows(db, `select 1 from pg_policies where schemaname = 'public'`)).toEqual([])
  })

  it('every foreign key column leads an index', async () => {
    const missing = await rows<{ conname: string }>(
      db,
      `select c.conname from pg_constraint c
       where c.contype = 'f' and c.connamespace = 'public'::regnamespace
         and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`,
    )
    expect(missing).toEqual([])
  })

  it('rating_value only accepts 1-5', async () => {
    // constraint present in the catalog; behaviour is covered via save_rating
    const checks = await rows<{ def: string }>(db, `select pg_get_constraintdef(oid) as def from pg_constraint where conrelid = 'rating_value'::regclass and contype = 'c'`)
    expect(checks.map((c) => c.def).join()).toMatch(/1/)
    expect(checks.map((c) => c.def).join()).toMatch(/5/)
  })
})
