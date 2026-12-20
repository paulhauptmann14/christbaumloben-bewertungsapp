import { revalidatePath } from 'next/cache'
import { getSupabase } from '@/db/supabase'
import type { ActionState, PhotoUpload } from '@/lib/action-state'
import { canAddPhoto, PHOTO_ROUND_FINISHED_HINT } from '@/lib/runde/rules'
import { idSchema } from '@/lib/validation'
import type { Round } from '@/server/rounds'
import { PhotoLimitError, RoundFinishedError } from '@/server/structure'
import { addTreePhoto, createPhotoUpload, deleteTreePhoto, type PhotoDeleter } from '@/server/tree-photos'

/**
 * The steps of adding and deleting a tree photo, shared by the organizer's actions (admin/actions.ts) and the
 * guests' (actions.ts). Each action checks who is calling first and then hands over the round it is allowed for.
 * Every argument here was bound or sent by the client: IDs are checked again.
 */

const INVALID_MESSAGE = 'Ungültige Anfrage. Bitte lade die Seite neu.'
export const PHOTO_FAILED = 'Das Foto konnte nicht hochgeladen werden. Versuch es noch einmal.'
const DELETE_FAILED = 'Das Foto konnte nicht gelöscht werden. Versuch es noch einmal.'
const PHOTO_GONE = 'Dieses Foto gibt es nicht mehr.'

const refresh = (code: string) => revalidatePath(`/runde/${code}`, 'layout')

/** Step 1: a signed URL the browser PUTs the downscaled JPEG to – refused early for a full tree or a finished round. */
export async function startPhotoUpload(round: Round, treeId: unknown): Promise<PhotoUpload> {
  const id = idSchema.safeParse(treeId)
  if (!id.success) return { ok: false, message: INVALID_MESSAGE }
  if (!canAddPhoto(round.status)) return { ok: false, message: PHOTO_ROUND_FINISHED_HINT }
  try {
    return { ok: true, ...(await createPhotoUpload(getSupabase(), round.id, id.data)) }
  } catch (error) {
    if (error instanceof PhotoLimitError) return { ok: false, message: error.message }
    return { ok: false, message: PHOTO_FAILED }
  }
}

/**
 * Step 3: the upload is done, the object becomes a photo of the tree (the service checks the path, the database
 * the limit and the status – and the object is removed again when it refuses). `uploader`: guest ID, null = organizer.
 */
export async function finishPhotoUpload(
  round: Round,
  treeId: unknown,
  uploader: string | null,
  path: unknown,
): Promise<ActionState> {
  const id = idSchema.safeParse(treeId)
  if (!id.success || typeof path !== 'string') return { message: INVALID_MESSAGE }
  try {
    await addTreePhoto(getSupabase(), round.id, id.data, uploader, path)
  } catch (error) {
    // The tree may have filled up meanwhile: the page should show the new state
    if (error instanceof PhotoLimitError) {
      refresh(round.code)
      return { message: error.message }
    }
    if (error instanceof RoundFinishedError) return { message: PHOTO_ROUND_FINISHED_HINT }
    return { message: PHOTO_FAILED }
  }
  refresh(round.code)
  return { ok: true }
}

/** Deletes a photo the caller may delete (the service limits guests to their own). */
export async function removeTreePhoto(round: Round, photoId: unknown, by: PhotoDeleter): Promise<ActionState> {
  const id = idSchema.safeParse(photoId)
  if (!id.success) return { message: INVALID_MESSAGE }
  let deleted: boolean
  try {
    deleted = await deleteTreePhoto(getSupabase(), round.id, id.data, by)
  } catch {
    return { message: DELETE_FAILED }
  }
  refresh(round.code)
  // Already gone (deleted on another device, or with its tree): the refreshed page shows the truth
  return deleted ? { ok: true } : { message: PHOTO_GONE }
}
