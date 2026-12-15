import type { PGlite } from '@electric-sql/pglite'

/** Runs one query and returns the first column of the first row (jsonb comes back parsed). */
export async function scalar<T = unknown>(db: PGlite, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<Record<string, T>>(sql, params)
  return Object.values(rows[0])[0]
}

export async function rows<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows
}

export type Criterion = { name: string; weight: number }
export const CLASSIC: Criterion[] = [
  { name: 'Wuchs & Form', weight: 1 },
  { name: 'Schmuck', weight: 1 },
  { name: 'Gesamteindruck', weight: 2 },
]

let codeCounter = 0

/** A round with the given criteria (default: 3), via create_round. */
export async function makeRound(db: PGlite, criteria: Criterion[] = CLASSIC) {
  const code = `T${String(++codeCounter).padStart(5, '0')}`
  const round = await scalar<{ id: string; code: string; status: string } | null>(
    db,
    `select to_jsonb(create_round($1, 'Testrunde', null, 'hash', $2::jsonb))`,
    [code, JSON.stringify(criteria)],
  )
  if (!round) throw new Error('create_round returned null')
  return round
}

export async function setStatus(db: PGlite, roundId: string, status: 'setup' | 'active' | 'finished') {
  await db.query(`update round set status = $2 where id = $1`, [roundId, status])
}

export async function addTree(db: PGlite, roundId: string, name: string, extra: Record<string, unknown> = {}) {
  return scalar<{ id: string; position: number; photo_path: string | null }>(
    db,
    `select to_jsonb(add_tree($1, $2::jsonb))`,
    [roundId, JSON.stringify({ name, ...extra })],
  )
}

export async function addParticipant(db: PGlite, roundId: string, name = 'Gast') {
  return scalar<string>(db, `insert into participant (round_id, name) values ($1, $2) returning id`, [roundId, name])
}

export async function criteriaIds(db: PGlite, roundId: string) {
  return (await rows<{ id: string }>(db, `select id from rating_criteria where round_id = $1 order by position`, [roundId])).map(
    (r) => r.id,
  )
}

export async function treePositions(db: PGlite, roundId: string) {
  return rows<{ id: string; name: string; position: number }>(
    db,
    `select id, name, position from tree where round_id = $1 order by position`,
    [roundId],
  )
}
