import { eq } from 'drizzle-orm'
import type { Db } from '@/db/types'
import { rounds } from '@/db/schema'
import type { PresetKey } from '@/lib/runde/presets'
import type { RoundStatus } from '@/lib/runde/rules'
import type { TreeFields } from '@/server/trees'
import { createRound, type Round } from '@/server/rounds'

export async function seedRound(
  db: Db,
  opts: { preset?: PresetKey; status?: RoundStatus } = {},
): Promise<Round> {
  const round = await createRound(db, {
    name: 'Testrunde',
    preset: opts.preset ?? 'classic',
    pin: '1234',
  })
  if (!opts.status || opts.status === round.status) return round
  return forceStatus(db, round.id, opts.status)
}

/** Sets the status directly, skipping the transition rules of setRoundStatus. */
export async function forceStatus(db: Db, roundId: string, status: RoundStatus): Promise<Round> {
  const [updated] = await db.update(rounds).set({ status }).where(eq(rounds.id, roundId)).returning()
  return updated
}

/** A tree with only a name – the description stays empty unless given. */
export const treeInput = (name: string, overrides: Partial<TreeFields> = {}): TreeFields => ({
  name,
  species: null,
  heightCm: null,
  description: null,
  ...overrides,
})
