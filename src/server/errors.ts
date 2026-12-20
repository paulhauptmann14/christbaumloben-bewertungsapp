import { PhotoLimitError, RoundFinishedError, StructureLockedError, TreeGoneError } from './structure'

/** What the SQL functions raise when the round is no longer in setup (see supabase/migrations). */
const STRUCTURE_LOCKED = 'structure_locked'
/** add_tree and add_tree_photo on a finished round */
const ROUND_FINISHED = 'round_finished'
/** add_tree_photo: the tree has all its photos / is not in the round */
const PHOTO_LIMIT = 'photo_limit'
const TREE_GONE = 'tree_gone'

/** Turns a Supabase/PostgREST error into the exception the callers expect. */
export function raise(error: { message: string }): never {
  if (error.message === STRUCTURE_LOCKED) throw new StructureLockedError()
  if (error.message === ROUND_FINISHED) throw new RoundFinishedError()
  if (error.message === PHOTO_LIMIT) throw new PhotoLimitError()
  if (error.message === TREE_GONE) throw new TreeGoneError()
  throw new Error(error.message)
}

type Result = { data: unknown; error: { message: string } | null }

/** The data of a Supabase response (null when there is none), or throws. */
export function unwrap<R extends Result>(result: R): NonNullable<R['data']> | null {
  if (result.error) raise(result.error)
  return (result.data ?? null) as NonNullable<R['data']> | null
}

/** For queries that can't return null data without an error (lists, inserts with select). */
export function unwrapRequired<R extends Result>(result: R): NonNullable<R['data']> {
  const data = unwrap(result)
  if (data === null) throw new Error('Unexpected empty response')
  return data
}

/** Throws on error, ignores the data (updates, deletes). */
export function check(result: { error: { message: string } | null }): void {
  if (result.error) raise(result.error)
}

/** Exact row count of a `select(..., { count: 'exact', head: true })` query. */
export function countOf(result: { count: number | null; error: { message: string } | null }): number {
  if (result.error) raise(result.error)
  return result.count ?? 0
}
