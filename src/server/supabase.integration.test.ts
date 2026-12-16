import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

// Runs against the REAL Supabase project from .env.local – only with RUN_SUPABASE_IT=1.
// Creates one round "E2E Smoke" and deletes it again at the end.
vi.mock('server-only', () => ({}))

const enabled = process.env.RUN_SUPABASE_IT === '1'

function loadEnvLocal() {
  try {
    for (const line of readFileSync(join(process.cwd(), '.env.local'), 'utf8').split('\n')) {
      const match = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (!match || line.trim().startsWith('#')) continue
      process.env[match[1]] ??= match[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  } catch {
    // No .env.local: the variables must come from the environment
  }
}

describe.skipIf(!enabled)('server functions against Supabase', () => {
  let roundId: string | undefined
  let sbRef: import('@/db/supabase').Sb | undefined

  afterAll(async () => {
    if (roundId && sbRef) {
      const { deleteRound } = await import('./rounds')
      await deleteRound(sbRef, roundId)
    }
  })

  it('runs a round from creation to results and deletes it', async () => {
    loadEnvLocal()
    const { getSupabase } = await import('@/db/supabase')
    const { createRound, getRoundByCode, setRoundStatus, verifyAdminPin, deleteRound } = await import('./rounds')
    const { addTree, listTrees, moveTree } = await import('./trees')
    const { listCriteria } = await import('./criteria')
    const { joinRound, getParticipantBySessionToken, listParticipantProgress, countParticipants } = await import(
      './participants'
    )
    const { saveGuestRating, getRating } = await import('./ratings')
    const { loadResults, listTreePraise } = await import('./results-data')
    const { StructureLockedError } = await import('./structure')
    const { deleteTree } = await import('./trees')

    const sb = getSupabase()
    sbRef = sb

    // Round with the preset's criteria
    const round = await createRound(sb, { name: 'E2E Smoke', description: 'Testlauf', preset: 'classic', pin: '4711' })
    roundId = round.id
    expect(round.status).toBe('setup')
    expect((await getRoundByCode(sb, round.code.toLowerCase()))?.id).toBe(round.id)
    const criteria = await listCriteria(sb, round.id)
    expect(criteria.map((c) => c.position)).toEqual([1, 2, 3, 4, 5])

    // Admin PIN: wrong then right
    expect(await verifyAdminPin(sb, round.code, '0000')).toEqual({ ok: false, reason: 'wrong_pin' })
    expect((await verifyAdminPin(sb, round.code, '4711')).ok).toBe(true)

    // A round without trees can start (trees are added while it runs); back to setup, then two trees
    expect(await setRoundStatus(sb, round.id, 'active')).toEqual({ ok: true })
    expect(await setRoundStatus(sb, round.id, 'setup')).toEqual({ ok: true })
    const first = await addTree(sb, round.id, { name: 'Nordmann Nord', species: 'nordmann', heightCm: 220, description: null })
    const second = await addTree(sb, round.id, { name: 'Fichte Süd', species: null, heightCm: null, description: 'Schief' })
    expect([first.position, second.position]).toEqual([1, 2])
    await moveTree(sb, round.id, second.id, 'up')
    expect((await listTrees(sb, round.id)).map((t) => t.name)).toEqual(['Fichte Süd', 'Nordmann Nord'])
    await moveTree(sb, round.id, second.id, 'down')
    expect(await setRoundStatus(sb, round.id, 'active')).toEqual({ ok: true })
    // Structure is locked now
    await expect(deleteTree(sb, round.id, first.id)).rejects.toBeInstanceOf(StructureLockedError)

    // Two guests join
    const anna = await joinRound(sb, round.id, 'Anna')
    const ben = await joinRound(sb, round.id, 'Ben')
    expect(await countParticipants(sb, round.id)).toBe(2)
    expect((await getParticipantBySessionToken(sb, round.id, anna.token))?.id).toBe(anna.participant.id)
    expect(await getParticipantBySessionToken(sb, round.id, 'unknown-token')).toBeNull()

    // Rate: first tree better than second
    const stars = (n: number) => Object.fromEntries(criteria.map((c) => [c.id, n]))
    const rate = (who: string, tree: { id: string; position: number }, n: number, praise: string | null = null) =>
      saveGuestRating(sb, { roundId: round.id, participantId: who, treeId: tree.id, shownPosition: tree.position, values: stars(n), praise, beer: null, schnaps: null, beerName: null, schnapsName: null })
    expect(await rate(anna.participant.id, first, 5, 'Traumbaum')).toEqual({ ok: true, position: 1, total: 2 })
    expect(await rate(anna.participant.id, second, 3)).toEqual({ ok: true, position: 2, total: 2 })
    expect(await rate(ben.participant.id, first, 4)).toEqual({ ok: true, position: 1, total: 2 })
    expect(await rate(ben.participant.id, second, 2)).toEqual({ ok: true, position: 2, total: 2 })

    // Wrong shown position → moved, nothing stored
    expect(
      await saveGuestRating(sb, {
        roundId: round.id,
        participantId: ben.participant.id,
        treeId: first.id,
        shownPosition: 2,
        values: stars(1),
        praise: null,
        beer: null,
        schnaps: null,
        beerName: null,
        schnapsName: null,
      }),
    ).toEqual({ ok: false, reason: 'moved' })
    expect((await getRating(sb, ben.participant.id, first.id))?.values[criteria[0].id]).toBe(4)

    // Results: first tree is rank 1 with 4.5
    const results = await loadResults(sb, round.id)
    expect(results.trees[0]).toMatchObject({ treeId: first.id, rank: 1, ratingCount: 2 })
    expect(results.trees[0].score).toBeCloseTo(4.5, 5)
    expect(results.trees[1]).toMatchObject({ treeId: second.id, rank: 2 })
    expect(await listTreePraise(sb, round.id)).toEqual({ [first.id]: ['Traumbaum'] })

    // Progress: both guests are done with both trees
    const progress = await listParticipantProgress(sb, round.id)
    expect(progress.map((p) => p.doneCount)).toEqual([2, 2])

    // Delete: gone, and its trees and guests with it
    await deleteRound(sb, round.id)
    expect(await getRoundByCode(sb, round.code)).toBeNull()
    expect(await countParticipants(sb, round.id)).toBe(0)
    roundId = undefined
  })
})
