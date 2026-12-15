import { and, asc, count, eq, gt, sql } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { participants, ratingValues, ratings, sessions, trees } from '@/db/schema'
import { parseRejoinToken, verifyRejoinToken } from '@/lib/auth/rejoin-token'
import { generateSessionToken, hashToken } from '@/lib/auth/tokens'
import { ratingState, type RingState } from '@/lib/runde/progress'
import { GUEST_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { countCriteria } from './criteria'
import { scoped } from './scoped'

/** A new guest session: the row stores only the token's hash, the token itself goes into the cookie. */
async function createSession(db: Db, participantId: string, now: Date) {
  const token = generateSessionToken()
  const expiresAt = new Date(now.getTime() + GUEST_SESSION_DAYS * 86_400_000)
  await db.insert(sessions).values({ participantId, tokenHash: hashToken(token), expiresAt })
  return { token, expiresAt }
}

export async function joinRound(db: Db, roundId: string, name: string, now: Date = new Date()) {
  return db.transaction(async (tx) => {
    const [participant] = await tx
      .insert(participants)
      .values({ roundId, name, createdAt: now })
      .returning({ id: participants.id, name: participants.name })
    const { token, expiresAt } = await createSession(tx, participant.id, now)
    return { participant, token, expiresAt }
  })
}

/** The guest a rejoin link belongs to – only within this round and only with the current link version. */
export async function findRejoinParticipant(
  db: Db,
  roundId: string,
  link: string,
  secret: string,
): Promise<{ id: string; name: string } | null> {
  const parsed = parseRejoinToken(link)
  if (!parsed) return null
  const [row] = await db
    .select({ id: participants.id, name: participants.name, rejoinVersion: participants.rejoinVersion })
    .from(participants)
    .where(scoped(participants, roundId, parsed.participantId))
  if (!row || !verifyRejoinToken(parsed, row.rejoinVersion, secret)) return null
  return { id: row.id, name: row.name }
}

/** A new session for the guest of a valid rejoin link. Other devices stay signed in; the link stays valid. */
export async function rejoinRound(db: Db, roundId: string, link: string, secret: string, now: Date = new Date()) {
  const participant = await findRejoinParticipant(db, roundId, link, secret)
  if (!participant) return null
  const { token, expiresAt } = await createSession(db, participant.id, now)
  return { participant, token, expiresAt }
}

/** "Link sperren": every older rejoin link of this guest stops working. Sessions already made stay. */
export async function lockRejoinLink(db: Db, roundId: string, participantId: string): Promise<boolean> {
  const updated = await db
    .update(participants)
    .set({ rejoinVersion: sql`${participants.rejoinVersion} + 1` })
    .where(scoped(participants, roundId, participantId))
    .returning({ id: participants.id })
  return updated.length > 0
}

export async function getParticipantBySessionToken(
  db: Db,
  roundId: string,
  token: string,
  now: Date = new Date(),
): Promise<{ id: string; name: string } | null> {
  const [row] = await db
    .select({ id: participants.id, name: participants.name })
    .from(sessions)
    .innerJoin(participants, eq(sessions.participantId, participants.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        eq(participants.roundId, roundId),
        gt(sessions.expiresAt, now),
      ),
    )
  return row ?? null
}

/** Number of guests only – for public views that must not show names (table view). */
export async function countParticipants(db: Db, roundId: string): Promise<number> {
  return db.$count(participants, eq(participants.roundId, roundId))
}

/** Removes a guest including sessions and ratings (cascade). Only within the own round. */
export async function removeParticipant(db: Db, roundId: string, participantId: string): Promise<boolean> {
  const removed = await db
    .delete(participants)
    .where(scoped(participants, roundId, participantId))
    .returning({ id: participants.id })
  return removed.length > 0
}

/** Progress per guest and tree (by position) – for the host's overview. */
export async function listParticipantProgress(db: Db, roundId: string) {
  const [people, treeRows, criteriaCount, valueCounts] = await Promise.all([
    db
      .select({ id: participants.id, name: participants.name, rejoinVersion: participants.rejoinVersion })
      .from(participants)
      .where(eq(participants.roundId, roundId))
      .orderBy(asc(participants.createdAt)),
    db.select({ id: trees.id }).from(trees).where(eq(trees.roundId, roundId)).orderBy(asc(trees.position)),
    countCriteria(db, roundId),
    db
      .select({ participantId: ratings.participantId, treeId: ratings.treeId, valueCount: count(ratingValues.id) })
      .from(ratings)
      .innerJoin(participants, eq(ratings.participantId, participants.id))
      .leftJoin(ratingValues, eq(ratingValues.ratingId, ratings.id))
      .where(eq(participants.roundId, roundId))
      .groupBy(ratings.id),
  ])

  const counts = new Map(valueCounts.map((r) => [`${r.participantId}:${r.treeId}`, r.valueCount]))
  return people.map((person) => {
    const states: RingState[] = treeRows.map((tree) => ratingState(counts.get(`${person.id}:${tree.id}`), criteriaCount))
    return { ...person, trees: states, doneCount: states.filter((s) => s === 'done').length }
  })
}
