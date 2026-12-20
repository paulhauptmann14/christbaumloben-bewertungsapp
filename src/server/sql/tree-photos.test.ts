import type { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { LIMITS } from '@/lib/limits'
import { applyMigration, createSqlDb, sqlDbBefore } from '@/test/sql-db'
import { addParticipant, addTree, makeRound, rows, scalar, setStatus } from './helpers'

const MIGRATION = '20261221000000_tree_photos.sql'

let db: PGlite
beforeEach(async () => {
  db = await createSqlDb()
})

let n = 0
const path = (roundId: string, treeId: string) => `${roundId}/${treeId}/${String(++n).padStart(8, '0')}-0000-4000-8000-000000000000.jpg`
const addPhoto = (roundId: string, treeId: string, participantId: string | null, p = path(roundId, treeId)) =>
  scalar<string>(db, `select add_tree_photo($1, $2, $3, $4)`, [roundId, treeId, participantId, p])
const photos = (treeId: string) =>
  rows<{ id: string; participant_id: string | null; path: string }>(
    db,
    `select id, participant_id, path from tree_photo where tree_id = $1 order by created_at, id`,
    [treeId],
  )

describe('add_tree_photo', () => {
  it('stores the photo with round, tree and uploader and returns its id', async () => {
    const round = await makeRound(db)
    const tree = await addTree(db, round.id, 'A')
    const guest = await addParticipant(db, round.id)
    const p = path(round.id, tree.id)
    const id = await addPhoto(round.id, tree.id, guest, p)
    expect(await photos(tree.id)).toEqual([{ id, participant_id: guest, path: p }])
  })

  it(`allows ${LIMITS.treePhotos} photos per tree in total, the organizer's included`, async () => {
    const round = await makeRound(db)
    await setStatus(db, round.id, 'active')
    const tree = await addTree(db, round.id, 'A')
    const other = await addTree(db, round.id, 'B')
    const anna = await addParticipant(db, round.id, 'Anna')
    const ben = await addParticipant(db, round.id, 'Ben')
    // The organizer (no participant) and two guests
    await addPhoto(round.id, tree.id, null)
    await addPhoto(round.id, tree.id, anna)
    for (let i = 2; i < LIMITS.treePhotos; i++) await addPhoto(round.id, tree.id, ben)
    await expect(addPhoto(round.id, tree.id, ben)).rejects.toMatchObject({ message: 'photo_limit', code: 'P0001' })
    await expect(addPhoto(round.id, tree.id, null)).rejects.toMatchObject({ message: 'photo_limit' })
    expect(await photos(tree.id)).toHaveLength(LIMITS.treePhotos)
    // The limit is per tree
    await addPhoto(round.id, other.id, anna)
    // A deleted photo frees its slot again
    await db.query(`delete from tree_photo where id = $1`, [(await photos(tree.id))[0].id])
    await addPhoto(round.id, tree.id, anna)
  })

  it('confirming the same path twice keeps one row and is not refused at the limit', async () => {
    const round = await makeRound(db)
    const tree = await addTree(db, round.id, 'A')
    const guest = await addParticipant(db, round.id)
    const first = path(round.id, tree.id)
    const id = await addPhoto(round.id, tree.id, guest, first)
    for (let i = 1; i < LIMITS.treePhotos; i++) await addPhoto(round.id, tree.id, guest)
    // Another guest replaying a known path neither adds a row nor takes the photo over
    const other = await addParticipant(db, round.id, 'Ben')
    expect(await addPhoto(round.id, tree.id, other, first)).toBe(id)
    const rowsNow = await photos(tree.id)
    expect(rowsNow).toHaveLength(LIMITS.treePhotos)
    expect(rowsNow.find((r) => r.id === id)?.participant_id).toBe(guest)
  })

  it('refuses photos once the round is finished, in setup and while active they work', async () => {
    const round = await makeRound(db)
    const tree = await addTree(db, round.id, 'A')
    await addPhoto(round.id, tree.id, null)
    await setStatus(db, round.id, 'active')
    await addPhoto(round.id, tree.id, null)
    await setStatus(db, round.id, 'finished')
    await expect(addPhoto(round.id, tree.id, null)).rejects.toMatchObject({ message: 'round_finished', code: 'P0001' })
    expect(await photos(tree.id)).toHaveLength(2)
  })

  it('refuses a tree of another round or one that is gone', async () => {
    const mine = await makeRound(db)
    const theirs = await makeRound(db)
    const tree = await addTree(db, theirs.id, 'Fremd')
    await expect(addPhoto(mine.id, tree.id, null, path(mine.id, tree.id))).rejects.toMatchObject({ message: 'tree_gone' })
    await expect(addPhoto(mine.id, '00000000-0000-4000-8000-000000000000', null)).rejects.toMatchObject({ message: 'tree_gone' })
    expect(await photos(tree.id)).toEqual([])
  })

  it('refuses a guest of another round', async () => {
    const mine = await makeRound(db)
    const theirs = await makeRound(db)
    const tree = await addTree(db, mine.id, 'A')
    const stranger = await addParticipant(db, theirs.id)
    await expect(addPhoto(mine.id, tree.id, stranger)).rejects.toMatchObject({ message: 'participant_gone' })
    expect(await photos(tree.id)).toEqual([])
  })
})

describe('tree_photo', () => {
  it('goes with its tree, its guest and its round', async () => {
    const round = await makeRound(db)
    const a = await addTree(db, round.id, 'A')
    const b = await addTree(db, round.id, 'B')
    const guest = await addParticipant(db, round.id)
    await addPhoto(round.id, a.id, guest)
    await addPhoto(round.id, b.id, guest)
    await addPhoto(round.id, b.id, null)
    await db.query(`delete from tree where id = $1`, [a.id])
    expect(await photos(a.id)).toEqual([])
    await db.query(`delete from participant where id = $1`, [guest])
    expect((await photos(b.id)).map((p) => p.participant_id)).toEqual([null])
    await db.query(`delete from round where id = $1`, [round.id])
    expect(await rows(db, `select 1 from tree_photo`)).toEqual([])
  })

  it('keeps paths unique', async () => {
    const round = await makeRound(db)
    const tree = await addTree(db, round.id, 'A')
    const p = path(round.id, tree.id)
    await db.query(`insert into tree_photo (round_id, tree_id, path) values ($1, $2, $3)`, [round.id, tree.id, p])
    await expect(
      db.query(`insert into tree_photo (round_id, tree_id, path) values ($1, $2, $3)`, [round.id, tree.id, p]),
    ).rejects.toThrow()
  })
})

describe('migration', () => {
  it('copies the existing tree photos as organizer photos and leaves photo_path in place', async () => {
    const old = await sqlDbBefore(MIGRATION)
    const round = await scalar<{ id: string }>(old, `select to_jsonb(create_round('OLD001', 'Alt', null, 'hash', '[]'::jsonb))`)
    const withPhoto = await scalar<{ id: string }>(
      old,
      `select to_jsonb(add_tree($1, jsonb_build_object('name', 'A', 'photoPath', $2::text)))`,
      [round.id, `${round.id}/x/a.jpg`],
    )
    await scalar(old, `select to_jsonb(add_tree($1, '{"name":"B"}'::jsonb))`, [round.id])

    await applyMigration(old, MIGRATION)
    expect(await rows(old, `select round_id, tree_id, participant_id, path from tree_photo`)).toEqual([
      { round_id: round.id, tree_id: withPhoto.id, participant_id: null, path: `${round.id}/x/a.jpg` },
    ])
    expect(await scalar(old, `select photo_path from tree where id = $1`, [withPhoto.id])).toBe(`${round.id}/x/a.jpg`)
    await old.close()
  })
})
