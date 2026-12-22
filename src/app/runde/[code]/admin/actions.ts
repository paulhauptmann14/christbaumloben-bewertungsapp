'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getSupabase } from '@/db/supabase'
import { clearAdminCookie } from '@/lib/auth/admin-session'
import { clearParticipantCookie } from '@/lib/auth/participant-session'
import type { ActionState, PhotoUpload } from '@/lib/action-state'
import { getAdminRound } from '@/lib/data'
import { normalizeCode } from '@/lib/runde/code'
import {
  criterionAddSchema,
  criterionNameSchema,
  criterionWeightSchema,
  directionSchema,
  formValue,
  idSchema,
  invalid,
  liveResultsSchema,
  settingsSchema,
  statusSchema,
  type Direction,
  treeInputSchema,
} from '@/lib/validation'
import { forgetLiveResults } from '@/server/live-results'
import { PRESET_KEYS } from '@/lib/runde/presets'
import { canAddTree, canSetWeight, TREE_ROUND_FINISHED_HINT, WEIGHT_LOCK_HINT } from '@/lib/runde/rules'
import { addCriterion, applyPreset, deleteCriterion, moveCriterion, renameCriterion, setCriterionWeight } from '@/server/criteria'
import { RoundFinishedError, StructureLockedError } from '@/server/structure'
import { lockRejoinLink, removeParticipant } from '@/server/participants'
import { deleteRound, updateRoundDetails, setLiveResults, setRoundStatus } from '@/server/rounds'
import { clearLogo, confirmLogo, createLogoUpload } from '@/server/logo'
import { addTree, deleteTree, moveTree, updateTree } from '@/server/trees'
import { finishPhotoUpload, removeTreePhoto, startPhotoUpload } from '../photo-steps'

const refresh = (code: string) => {
  forgetLiveResults(code)
  revalidatePath(`/runde/${code}`, 'layout')
}
const INVALID: ActionState = { message: 'Ungültige Anfrage. Bitte lade die Seite neu.' }

/** Silently ignore locked structure changes (round running) – the UI disables the buttons anyway. */
async function unlessLocked(change: () => Promise<unknown>): Promise<void> {
  try {
    await change()
  } catch (error) {
    if (!(error instanceof StructureLockedError)) throw error
  }
}

export async function updateSettingsAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const raw = { name: formValue(fd, 'name'), description: formValue(fd, 'description') }
  const parsed = settingsSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  await updateRoundDetails(getSupabase(), round.id, parsed.data)
  refresh(round.code)
  return { ok: true, message: 'Gespeichert.' }
}

/** Allowed in every status; guests pick it up with their next refresh. */
export async function setLiveResultsAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const parsed = liveResultsSchema.safeParse(fd.get('enabled'))
  if (!parsed.success) return INVALID
  await setLiveResults(getSupabase(), round.id, parsed.data === 'true')
  refresh(round.code)
  return { ok: true, message: 'Gespeichert.' }
}

export async function setStatusAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const parsed = statusSchema.safeParse(fd.get('to'))
  if (!parsed.success) return { message: 'Unbekannter Status.' }
  const result = await setRoundStatus(getSupabase(), round.id, parsed.data)
  if (!result.ok) return { message: result.reason }
  refresh(round.code)
  return { ok: true }
}

const treeRaw = (fd: FormData) => ({
  name: formValue(fd, 'name'),
  species: formValue(fd, 'species'),
  heightCm: formValue(fd, 'heightCm'),
  description: formValue(fd, 'description'),
})

export async function addTreeAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const raw = treeRaw(fd)
  const parsed = treeInputSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  // Cheap pre-check; the database refuses it for real (the round may end between page load and save)
  if (!canAddTree(round.status)) return { message: TREE_ROUND_FINISHED_HINT }
  let tree
  try {
    tree = await addTree(getSupabase(), round.id, parsed.data)
  } catch (error) {
    if (error instanceof RoundFinishedError) return { message: TREE_ROUND_FINISHED_HINT }
    throw error
  }
  refresh(round.code)
  // The form uploads the chosen photo next, for this tree; the position tells the new-tree page where to go
  return { ok: true, treeId: tree.id, position: tree.position }
}

export async function updateTreeAction(
  code: string,
  treeId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(treeId).success) return INVALID
  const raw = treeRaw(fd)
  const parsed = treeInputSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  await updateTree(getSupabase(), round.id, treeId, parsed.data)
  refresh(round.code)
  return { ok: true }
}

export async function deleteTreeAction(code: string, treeId: string): Promise<void> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(treeId).success) return
  // The service removes the photos' objects once the tree is gone
  await unlessLocked(() => deleteTree(getSupabase(), round.id, treeId))
  refresh(round.code)
}

/** Step 1 of adding a photo: a signed URL the browser PUTs the downscaled JPEG to (until the round ends, max. 3 per tree). */
export async function createPhotoUploadAction(code: string, treeId: string): Promise<PhotoUpload> {
  const round = await getAdminRound(code)
  return startPhotoUpload(round, treeId)
}

/** Step 3: the upload is done, the object becomes an organizer photo of the tree. */
export async function confirmPhotoAction(code: string, treeId: string, path: string): Promise<ActionState> {
  const round = await getAdminRound(code)
  return finishPhotoUpload(round, treeId, null, path)
}

/** The organizer deletes any photo of the round, guests' included – in every status. */
export async function deletePhotoAction(code: string, photoId: string): Promise<ActionState> {
  const round = await getAdminRound(code)
  return removeTreePhoto(round, photoId, { admin: true })
}

const LOGO_FAILED = 'Das Logo konnte nicht hochgeladen werden. Versuch es noch einmal.'

/** Step 1 of a logo upload: a signed URL the browser PUTs the downscaled PNG to. Allowed in every status. */
export async function createLogoUploadAction(code: string): Promise<PhotoUpload> {
  const round = await getAdminRound(code)
  try {
    return { ok: true, ...(await createLogoUpload(getSupabase(), round.id)) }
  } catch {
    return { ok: false, message: LOGO_FAILED }
  }
}

/** Step 3: the upload is done, the object becomes the round's logo (the service checks the path). */
export async function confirmLogoAction(code: string, path: string): Promise<ActionState> {
  const round = await getAdminRound(code)
  if (typeof path !== 'string') return INVALID
  try {
    await confirmLogo(getSupabase(), round.id, path)
  } catch {
    return { message: LOGO_FAILED }
  }
  refresh(round.code)
  return { ok: true }
}

export async function clearLogoAction(code: string): Promise<ActionState> {
  const round = await getAdminRound(code)
  await clearLogo(getSupabase(), round.id)
  refresh(round.code)
  return { ok: true }
}

export async function moveTreeAction(code: string, treeId: string, direction: Direction): Promise<void> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(treeId).success || !directionSchema.safeParse(direction).success) return
  await moveTree(getSupabase(), round.id, treeId, direction)
  refresh(round.code)
}

export async function addCriterionAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const raw = { name: formValue(fd, 'name'), bonus: formValue(fd, 'bonus') }
  const parsed = criterionAddSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  try {
    await addCriterion(getSupabase(), round.id, parsed.data.name, parsed.data.bonus)
  } catch (error) {
    if (error instanceof StructureLockedError) return { message: error.message, values: raw }
    throw error
  }
  refresh(round.code)
  return { ok: true }
}

export async function renameCriterionAction(
  code: string,
  criterionId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(criterionId).success) return INVALID
  const raw = { name: formValue(fd, 'name') }
  const parsed = criterionNameSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)
  await renameCriterion(getSupabase(), round.id, criterionId, parsed.data.name)
  refresh(round.code)
  return { ok: true }
}

/** How much a main criterion counts – in setup and during the round, not once the result is final. */
export async function setCriterionWeightAction(
  code: string,
  criterionId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(criterionId).success) return INVALID
  if (!canSetWeight(round.status)) return { message: WEIGHT_LOCK_HINT }
  const parsed = criterionWeightSchema.safeParse(formValue(fd, 'weight'))
  if (!parsed.success) return INVALID
  await setCriterionWeight(getSupabase(), round.id, criterionId, parsed.data)
  refresh(round.code)
  return { ok: true }
}

export async function deleteCriterionAction(code: string, criterionId: string): Promise<void> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(criterionId).success) return
  // The service refuses to delete the last criterion; the UI disables the button then anyway
  await unlessLocked(() => deleteCriterion(getSupabase(), round.id, criterionId))
  refresh(round.code)
}

export async function moveCriterionAction(code: string, criterionId: string, direction: Direction): Promise<void> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(criterionId).success || !directionSchema.safeParse(direction).success) return
  await unlessLocked(() => moveCriterion(getSupabase(), round.id, criterionId, direction))
  refresh(round.code)
}

/** Switches the rating system (scale + all criteria). Setup only and only without ratings – the service enforces both. */
export async function applyPresetAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const parsed = z.enum(PRESET_KEYS).safeParse(fd.get('preset'))
  if (!parsed.success) return { message: 'Wähle ein Bewertungssystem aus.' }
  try {
    const result = await applyPreset(getSupabase(), round.id, parsed.data)
    if (!result.ok) return { message: result.reason }
  } catch (error) {
    if (error instanceof StructureLockedError) {
      return { message: 'Das Bewertungssystem lässt sich nur in der Vorbereitung ändern.' }
    }
    throw error
  }
  refresh(round.code)
  return { ok: true }
}

export async function removeParticipantAction(code: string, participantId: string): Promise<void> {
  const round = await getAdminRound(code)
  if (!idSchema.safeParse(participantId).success) return
  await removeParticipant(getSupabase(), round.id, participantId)
  refresh(round.code)
}

/** "Link sperren": the guest's older rejoin links stop working, the page then shows a new one. */
export async function lockRejoinLinkAction(code: string, participantId: unknown): Promise<void> {
  const round = await getAdminRound(code)
  const id = idSchema.safeParse(participantId)
  if (!id.success) return
  await lockRejoinLink(getSupabase(), round.id, id.data)
  refresh(round.code)
}

/** Deleting requires typing the code – so it can't happen by accident. */
/** Ends the admin sign-in on this device only. Whoever also joined as a guest stays in the round. */
export async function signOutAction(code: string): Promise<ActionState> {
  const round = await getAdminRound(code)
  await clearAdminCookie(round.code)
  redirect(`/manage?code=${round.code}&signedout=1`)
}

export async function deleteRoundAction(code: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const round = await getAdminRound(code)
  const confirm = formValue(fd, 'confirm')
  if (normalizeCode(confirm) !== round.code) {
    return { fieldErrors: { confirm: ['Gib zur Bestätigung den Code der Runde ein.'] }, values: { confirm } }
  }
  await deleteRound(getSupabase(), round.id)
  await clearAdminCookie(round.code)
  await clearParticipantCookie(round.code)
  // The home page confirms it once ("Runde gelöscht.")
  redirect('/?deleted=1')
}
