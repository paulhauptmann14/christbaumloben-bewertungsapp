import { and, eq } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'

/**
 * "This row, but only within this round": the condition that keeps a host from reading or changing
 * another round's trees, guests or criteria by sending a foreign ID.
 */
export const scoped = (table: { id: AnyPgColumn; roundId: AnyPgColumn }, roundId: string, id: string) =>
  and(eq(table.id, id), eq(table.roundId, roundId))
