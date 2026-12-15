import { beforeEach, expect, it } from 'vitest'
import { createTestDb } from '@/test/db'
import { seedTasting, wineInput } from '@/test/factories'
import type { Db } from '@/db/types'
import { listCriteria } from './criteria'
import { joinTasting } from './participants'
import { getWineListItems } from './participant-view'
import { saveRating } from './ratings'
import { addWine } from './wines'

let db: Db
beforeEach(async () => {
  db = await createTestDb()
})

it('lists wines by name with per-wine state', async () => {
  const t = await seedTasting(db, { preset: 'simple', status: 'active' })
  const [gesamt] = await listCriteria(db, t.id)
  const w1 = await addWine(db, t.id, wineInput('Nordmanntanne', { description: 'Dicht & gerade' }))
  await addWine(db, t.id, wineInput('Blaufichte'))
  const { participant } = await joinTasting(db, t.id, 'Anna')
  await saveRating(db, { participantId: participant.id, wineId: w1.id, values: { [gesamt.id]: 4 }, notes: null })

  expect(await getWineListItems(db, t, participant.id)).toEqual([
    { position: 1, title: 'Nordmanntanne', description: 'Dicht & gerade', state: 'done', href: `/tasting/${t.code}/wine/1` },
    { position: 2, title: 'Blaufichte', description: null, state: 'open', href: `/tasting/${t.code}/wine/2` },
  ])
})
