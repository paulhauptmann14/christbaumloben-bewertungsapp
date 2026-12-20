'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getSupabase } from '@/db/supabase'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant, setParticipantCookie } from '@/lib/auth/participant-session'
import type { ActionState, PhotoUpload } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { requireRound } from '@/lib/data'
import { getSessionSecret } from '@/lib/env'
import { canJoin, canRate } from '@/lib/runde/rules'
import { formValue, idSchema, invalid, joinSchema, parseRatingForm, positionSchema } from '@/lib/validation'
import { listCriteria } from '@/server/criteria'
import { joinRound, rejoinRound } from '@/server/participants'
import { saveGuestRating, type GuestRatingResult } from '@/server/ratings'
import { getTreeById } from '@/server/trees'
import { finishPhotoUpload, removeTreePhoto, startPhotoUpload } from './photo-steps'

const refresh = (code: string) => revalidatePath(`/runde/${code}`, 'layout')

export async function joinAction(code: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const round = await requireRound(code)
  if (!canJoin(round.status)) redirect(`/runde/${round.code}/ergebnis`)

  const raw = { name: formValue(formData, 'name') }
  const parsed = joinSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, raw)

  const { token, expiresAt } = await joinRound(getSupabase(), round.id, parsed.data.name)
  await setParticipantCookie(round.code, token, expiresAt)
  refresh(round.code)
  redirect(`/runde/${round.code}`)
}

// Bound from the client – only a length check here, rejoinRound() checks shape and signature
const rejoinLinkSchema = z.string().max(LIMITS.rejoinLink)

/**
 * "Als Anna weitermachen": a new session for the guest of the rejoin link the host sent.
 * The form has no fields – useActionState's (prev, formData) are simply not taken.
 */
export async function rejoinAction(code: string, link: unknown): Promise<ActionState> {
  const round = await requireRound(code)
  if (round.status === 'finished') redirect(`/runde/${round.code}/ergebnis`)

  const parsed = rejoinLinkSchema.safeParse(link)
  const rejoined = parsed.success ? await rejoinRound(getSupabase(), round.id, parsed.data, getSessionSecret()) : null
  if (!rejoined) return { message: 'Dieser Link gilt nicht mehr. Frag den Organisator nach einem neuen.' }

  await setParticipantCookie(round.code, rejoined.token, rejoined.expiresAt)
  refresh(round.code)
  redirect(`/runde/${round.code}`)
}

type RefusedReason = Extract<GuestRatingResult, { ok: false }>['reason']

/** Why a rating was not stored, in the guest's words; a finished round sends them to the results. */
function ratingRefused(code: string, reason: RefusedReason, shown: number | null): ActionState {
  switch (reason) {
    case 'finished':
      redirect(`/runde/${code}/ergebnis?ended=1`)
    case 'paused':
      // The host went back to preparation while the guest was rating
      return { message: 'Der Organisator hat kurz angehalten. Deine Sterne stehen noch hier – speicher gleich nochmal.' }
    case 'tree_gone':
      return { message: 'Diesen Baum gibt es nicht mehr.' }
    case 'incomplete':
      return { message: 'Gib für jedes Kriterium Sterne.' }
    case 'moved': {
      // The host reordered while this page was open: the tree in front of the guest is now
      // another tree. Don't guess where the stars belong – ask for a reload instead.
      const label = shown === null ? 'Dieser Baum' : `Baum #${shown}`
      return {
        reload: true,
        message: `Der Organisator hat die Reihenfolge gerade geändert – ${label} ist jetzt ein anderer. Lade die Seite neu und bewerte noch einmal.`,
      }
    }
  }
}

/**
 * Bound to the tree ID, not the number: if the host deletes or moves a tree meanwhile,
 * the stars still land on the right tree. `shownPosition` is the number the page showed;
 * saveGuestRating checks it and the status again in the saving transaction.
 */
export async function saveRatingAction(
  code: string,
  treeId: string,
  shownPosition: unknown,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const round = await requireRound(code)
  const validId = idSchema.safeParse(treeId).success
  const shown = positionSchema.safeParse(shownPosition)
  // Seat, tree and criteria in one round trip; the checks below keep their order
  const lookup = canRate(round.status) && validId && shown.success
  const [participant, tree, criteria] = await Promise.all([
    getCurrentParticipant(round),
    lookup ? getTreeById(getSupabase(), round.id, treeId) : null,
    lookup ? listCriteria(getSupabase(), round.id) : [],
  ])
  if (!participant) redirect(`/runde/${round.code}`)
  // Early answers from the lookup; the transaction in saveGuestRating has the last word
  if (!canRate(round.status)) {
    return ratingRefused(round.code, round.status === 'finished' ? 'finished' : 'paused', null)
  }
  if (!validId) return ratingRefused(round.code, 'tree_gone', null)
  if (!shown.success) return ratingRefused(round.code, 'moved', null)
  // Before the form check: a guest whose tree was moved or deleted shouldn't fix missing stars first
  // and lose them on the reload afterwards
  if (!tree) return ratingRefused(round.code, 'tree_gone', shown.data)
  if (tree.position !== shown.data) return ratingRefused(round.code, 'moved', shown.data)

  const parsed = parseRatingForm(formData, criteria)
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors, message: parsed.message }

  // Only the service call is guarded: redirect()/notFound() below end the action by throwing on purpose.
  // A database or network failure keeps the guest (and their stars) on the page instead of the error boundary.
  let saved: Awaited<ReturnType<typeof saveGuestRating>>
  try {
    saved = await saveGuestRating(getSupabase(), {
      roundId: round.id,
      participantId: participant.id,
      treeId,
      shownPosition: shown.data,
      values: parsed.values,
      praise: parsed.praise,
      beer: parsed.beer,
      schnaps: parsed.schnaps,
      beerName: parsed.beerName,
      schnapsName: parsed.schnapsName,
    })
  } catch (error) {
    // Error type only: messages from the database can carry names or ids
    console.error('saveGuestRating failed', error instanceof Error ? error.name : typeof error)
    return { message: 'Speichern hat nicht geklappt. Bitte versuch es gleich nochmal.' }
  }
  if (!saved.ok) return ratingRefused(round.code, saved.reason, shown.data)
  refresh(round.code)

  // Next tree in the current order (counted in the saving transaction)
  redirect(
    saved.position < saved.total
      ? `/runde/${round.code}/baum/${saved.position + 1}?saved=${saved.position}`
      : `/runde/${round.code}?saved=${saved.position}`,
  )
}

const NOT_JOINED = 'Tritt der Runde zuerst bei, dann kannst du Fotos hinzufügen.'

/**
 * Step 1 of a guest's photo: a signed URL for the downscaled JPEG. Bound to the tree ID; the step checks it,
 * the status and the limit (3 per tree, everyone's together).
 */
export async function createGuestPhotoUploadAction(code: string, treeId: unknown): Promise<PhotoUpload> {
  const round = await requireRound(code)
  if (!(await getCurrentParticipant(round))) return { ok: false, message: NOT_JOINED }
  return startPhotoUpload(round, treeId)
}

/** Step 3: the upload is done, it becomes the guest's photo of the tree (the database has the last word on the limit). */
export async function confirmGuestPhotoAction(code: string, treeId: unknown, path: unknown): Promise<ActionState> {
  const round = await requireRound(code)
  const participant = await getCurrentParticipant(round)
  if (!participant) return { message: NOT_JOINED }
  return finishPhotoUpload(round, treeId, participant.id, path)
}

/** A guest deletes their own photo; signed in as organizer on this device, any photo of the round. */
export async function deleteGuestPhotoAction(code: string, photoId: unknown): Promise<ActionState> {
  const round = await requireRound(code)
  const [participant, admin] = await Promise.all([getCurrentParticipant(round), isAdmin(round)])
  if (admin) return removeTreePhoto(round, photoId, { admin: true })
  if (!participant) return { message: NOT_JOINED }
  return removeTreePhoto(round, photoId, { participantId: participant.id })
}
