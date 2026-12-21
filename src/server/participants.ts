import type { Sb } from '@/db/supabase'
import { parseRejoinToken, verifyRejoinToken } from '@/lib/auth/rejoin-token'
import { generateSessionToken, hashToken } from '@/lib/auth/tokens'
import { countDone, ratingState, type RingState } from '@/lib/runde/progress'
import { GUEST_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { countCriteria } from './criteria'
import { check, countOf, raise, unwrap, unwrapRequired } from './errors'
import { removePhotosQuietly } from './photos'
import { treePhotoPaths } from './tree-photos'

/** A new guest session: the row stores only the token's hash, the token itself goes into the cookie. */
async function createSession(sb: Sb, participantId: string, now: Date) {
  const token = generateSessionToken()
  const expiresAt = new Date(now.getTime() + GUEST_SESSION_DAYS * 86_400_000)
  check(
    await sb
      .from('session')
      .insert({ participant_id: participantId, token_hash: hashToken(token), expires_at: expiresAt.toISOString() }),
  )
  return { token, expiresAt }
}

export async function joinRound(sb: Sb, roundId: string, name: string, now: Date = new Date()) {
  const row = unwrapRequired(
    await sb
      .from('participant')
      .insert({ round_id: roundId, name, created_at: now.toISOString() })
      .select('id, name')
      .single(),
  )
  const participant = { id: row.id, name: row.name }
  try {
    const { token, expiresAt } = await createSession(sb, participant.id, now)
    return { participant, token, expiresAt }
  } catch (error) {
    // No transaction across two inserts: don't leave a guest without a session behind
    await sb.from('participant').delete().eq('id', participant.id)
    throw error
  }
}

/** The guest a rejoin link belongs to – only within this round and only with the current link version. */
export async function findRejoinParticipant(
  sb: Sb,
  roundId: string,
  link: string,
  secret: string,
): Promise<{ id: string; name: string } | null> {
  const parsed = parseRejoinToken(link)
  if (!parsed) return null
  const row = unwrap(
    await sb
      .from('participant')
      .select('id, name, rejoin_version')
      .eq('id', parsed.participantId)
      .eq('round_id', roundId)
      .maybeSingle(),
  )
  if (!row || !verifyRejoinToken(parsed, row.rejoin_version, secret)) return null
  return { id: row.id, name: row.name }
}

/** A new session for the guest of a valid rejoin link. Other devices stay signed in; the link stays valid. */
export async function rejoinRound(sb: Sb, roundId: string, link: string, secret: string, now: Date = new Date()) {
  const participant = await findRejoinParticipant(sb, roundId, link, secret)
  if (!participant) return null
  const { token, expiresAt } = await createSession(sb, participant.id, now)
  return { participant, token, expiresAt }
}

/** "Link sperren": every older rejoin link of this guest stops working. Sessions already made stay. */
export async function lockRejoinLink(sb: Sb, roundId: string, participantId: string): Promise<boolean> {
  // PostgREST can't increment: read the version and write version + 1 only if it is still the same
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = unwrap(
      await sb.from('participant').select('rejoin_version').eq('id', participantId).eq('round_id', roundId).maybeSingle(),
    )
    if (!row) return false
    const updated = unwrapRequired(
      await sb
        .from('participant')
        .update({ rejoin_version: row.rejoin_version + 1 })
        .eq('id', participantId)
        .eq('round_id', roundId)
        .eq('rejoin_version', row.rejoin_version)
        .select('id'),
    )
    if (updated.length > 0) return true
  }
  throw new Error('Could not lock the rejoin link')
}

export async function getParticipantBySessionToken(
  sb: Sb,
  roundId: string,
  token: string,
  now: Date = new Date(),
): Promise<{ id: string; name: string } | null> {
  const row = unwrap(
    await sb
      .from('session')
      .select('participant!inner(id, name, round_id)')
      .eq('token_hash', hashToken(token))
      .eq('participant.round_id', roundId)
      .gt('expires_at', now.toISOString())
      .maybeSingle(),
  )
  return row ? { id: row.participant.id, name: row.participant.name } : null
}

/** Number of guests only – for public views that must not show names (table view). */
export async function countParticipants(sb: Sb, roundId: string): Promise<number> {
  return countOf(await sb.from('participant').select('id', { count: 'exact', head: true }).eq('round_id', roundId))
}

/**
 * Removes a guest including sessions, ratings and photos (cascade). Only within the own round. The objects of
 * the guest's photos are removed from Storage afterwards.
 */
export async function removeParticipant(sb: Sb, roundId: string, participantId: string): Promise<boolean> {
  const paths = await treePhotoPaths(sb, roundId, { participantId })
  const removed = unwrapRequired(
    await sb.from('participant').delete().eq('id', participantId).eq('round_id', roundId).select('id'),
  )
  if (removed.length > 0 && paths.length > 0) await removePhotosQuietly(sb, paths)
  return removed.length > 0
}

type ValueCount = { participantId: string; treeId: string; valueCount: number }

/** Progress per guest and tree (by position) – for the host's overview. */
export async function listParticipantProgress(sb: Sb, roundId: string) {
  const [peopleRes, treesRes, criteriaCount, countsRes] = await Promise.all([
    sb
      .from('participant')
      .select('id, name, rejoin_version, own_tree_id')
      .eq('round_id', roundId)
      .order('created_at', { ascending: true }),
    sb.from('tree').select('id').eq('round_id', roundId).order('position', { ascending: true }),
    countCriteria(sb, roundId),
    // One jsonb value: PostgREST would cut a flat list of ratings at 1000 rows
    sb.rpc('rating_value_counts', { p_round_id: roundId }),
  ])
  const people = unwrapRequired(peopleRes)
  const treeRows = unwrapRequired(treesRes)
  if (countsRes.error) raise(countsRes.error)
  const valueCounts = countsRes.data as ValueCount[]

  const counts = new Map(valueCounts.map((r) => [`${r.participantId}:${r.treeId}`, r.valueCount]))
  return people.map((row) => {
    const person = { id: row.id, name: row.name, rejoinVersion: row.rejoin_version }
    const states: RingState[] = treeRows.map((tree) =>
      tree.id === row.own_tree_id ? 'own' : ratingState(counts.get(`${person.id}:${tree.id}`), criteriaCount),
    )
    return { ...person, trees: states, doneCount: countDone(states.map((state) => ({ state }))) }
  })
}

/**
 * Names by participant ID – only for the statistics at the end ("Strengster Juror" …), which are the one place
 * that shows guest names next to results. Never hand this map to a page as a whole.
 */
export async function listParticipantNames(sb: Sb, roundId: string): Promise<Record<string, string>> {
  const rows = unwrapRequired(await sb.from('participant').select('id, name').eq('round_id', roundId))
  return Object.fromEntries(rows.map((row) => [row.id, row.name]))
}
