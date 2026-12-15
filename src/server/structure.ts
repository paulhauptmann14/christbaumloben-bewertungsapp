import { eq } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { rounds } from '@/db/schema'
import { STRUCTURE_LOCK_HINT, canEditStructure } from '@/lib/runde/rules'

export class StructureLockedError extends Error {
  constructor() {
    super(STRUCTURE_LOCK_HINT)
    this.name = 'StructureLockedError'
  }
}

/**
 * Checked in the service so no caller can bypass the lock. Call inside the transaction that makes the change:
 * the round row stays locked until it ends, so a concurrent setRoundStatus (FOR UPDATE) either finishes
 * first – then this sees 'active' – or waits until the change is committed. FOR NO KEY UPDATE like
 * lockRound in trees.ts: guests joining (FK checks, FOR KEY SHARE) are not blocked; a rating being
 * saved (saveGuestRating, FOR SHARE) is waited for.
 */
export async function assertStructureEditable(db: Db, roundId: string): Promise<void> {
  const [round] = await db
    .select({ status: rounds.status })
    .from(rounds)
    .where(eq(rounds.id, roundId))
    .for('no key update')
  if (!round || !canEditStructure(round.status)) throw new StructureLockedError()
}
