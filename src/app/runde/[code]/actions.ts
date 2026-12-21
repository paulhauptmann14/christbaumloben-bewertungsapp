'use server'

import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { getSupabase } from '@/db/supabase'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant, setParticipantCookie } from '@/lib/auth/participant-session'
import type { ActionState, PhotoUpload, ResendResult } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { getRound, requireRound } from '@/lib/data'
import { getSessionSecret } from '@/lib/env'
import { canJoin, canRate } from '@/lib/runde/rules'
import { formValue, idSchema, invalid, joinSchema, parseRatingForm, positionSchema } from '@/lib/validation'
import { forgetLiveResults } from '@/server/live-results'
import { listCriteria } from '@/server/criteria'
import { getOwnTreeId, setOwnTree } from '@/server/own-tree'
import { joinRound, rejoinRound } from '@/server/participants'
import { saveGuestRating, type GuestRatingResult } from '@/server/ratings'
import type { Round } from '@/server/rounds'
import { getTreeById } from '@/server/trees'
import { finishPhotoUpload, removeTreePhoto, startPhotoUpload } from './photo-steps'

const refresh = (code: string) => {
  forgetLiveResults(code)
  revalidatePath(`/runde/${code}`, 'layout')
}

export async function joinAction(code: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const round = await requireRound(code)
  if (!canJoin(round.status)) redirect(`/runde/${round.code}/ergebnis`)

  // An old tab with the form still open: the guest already has a seat, a second one would never rate
  if (await getCurrentParticipant(round)) redirect(`/runde/${round.code}`)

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

const TREE_GONE = 'Diesen Baum gibt es nicht mehr.'
const INCOMPLETE = 'Gib für jedes Kriterium Sterne.'
const SAVE_FAILED = 'Speichern hat nicht geklappt. Bitte versuch es gleich nochmal.'

/** Why a rating was not stored, in the guest's words; a finished round sends them to the results. */
function ratingRefused(code: string, reason: RefusedReason, shown: number | null): ActionState {
  switch (reason) {
    case 'finished':
      redirect(`/runde/${code}/ergebnis?ended=1`)
    case 'paused':
      // The host went back to preparation while the guest was rating
      return { message: 'Der Organisator hat kurz angehalten. Deine Sterne stehen noch hier – speicher gleich nochmal.' }
    case 'tree_gone':
      return { message: TREE_GONE }
    case 'incomplete':
      return { message: INCOMPLETE }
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

type StoreOutcome =
  | { kind: 'saved'; position: number; total: number }
  | { kind: 'no_seat' }
  | { kind: 'refused'; reason: RefusedReason; shown: number | null }
  | { kind: 'invalid'; state: ActionState }
  | { kind: 'failed' }

/** A failed lookup must not reach the error page either: it would replace the form with the guest's stars. */
function lookupFailed(error: unknown): undefined {
  console.error('rating lookup failed', error instanceof Error ? error.name : typeof error)
}

/**
 * All checks and the save of a guest's rating, shared by the form (saveRatingAction) and a rating
 * that was kept on the phone without network (resendRatingAction). Never redirects itself.
 */
async function storeRating(round: Round, treeId: unknown, shownPosition: unknown, formData: FormData): Promise<StoreOutcome> {
  const id = idSchema.safeParse(treeId)
  const shown = positionSchema.safeParse(shownPosition)
  // Seat, tree and criteria in one round trip; the checks below keep their order
  const lookup = canRate(round.status) && id.success && shown.success
  const found = await Promise.all([
    getCurrentParticipant(round),
    lookup ? getTreeById(getSupabase(), round.id, id.data) : null,
    lookup ? listCriteria(getSupabase(), round.id) : [],
  ]).catch(lookupFailed)
  if (!found) return { kind: 'failed' }
  const [participant, tree, criteria] = found
  if (!participant) return { kind: 'no_seat' }
  // Early answers from the lookup; the transaction in saveGuestRating has the last word
  if (!canRate(round.status)) {
    return { kind: 'refused', reason: round.status === 'finished' ? 'finished' : 'paused', shown: null }
  }
  if (!id.success) return { kind: 'refused', reason: 'tree_gone', shown: null }
  if (!shown.success) return { kind: 'refused', reason: 'moved', shown: null }
  // Before the form check: a guest whose tree was moved or deleted shouldn't fix missing stars first
  // and lose them on the reload afterwards
  if (!tree) return { kind: 'refused', reason: 'tree_gone', shown: shown.data }
  if (tree.position !== shown.data) return { kind: 'refused', reason: 'moved', shown: shown.data }

  const parsed = parseRatingForm(formData, criteria)
  if (!parsed.ok) return { kind: 'invalid', state: { fieldErrors: parsed.fieldErrors, message: parsed.message } }

  // A database or network failure keeps the guest (and their stars) on the page instead of the error boundary
  let saved: Awaited<ReturnType<typeof saveGuestRating>>
  try {
    saved = await saveGuestRating(getSupabase(), {
      roundId: round.id,
      participantId: participant.id,
      treeId: id.data,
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
    return { kind: 'failed' }
  }
  if (!saved.ok) return { kind: 'refused', reason: saved.reason, shown: shown.data }
  return { kind: 'saved', position: saved.position, total: saved.total }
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
  const round = await getRound(code).catch(lookupFailed)
  if (round === undefined) return { message: SAVE_FAILED }
  if (!round) notFound()
  const outcome = await storeRating(round, treeId, shownPosition, formData)
  switch (outcome.kind) {
    case 'no_seat':
      redirect(`/runde/${round.code}`)
    case 'refused':
      return ratingRefused(round.code, outcome.reason, outcome.shown)
    case 'invalid':
      return outcome.state
    case 'failed':
      return { message: SAVE_FAILED }
    case 'saved':
      refresh(round.code)
      // Next tree in the current order (counted in the saving transaction)
      redirect(
        outcome.position < outcome.total
          ? `/runde/${round.code}/baum/${outcome.position + 1}?saved=${outcome.position}`
          : `/runde/${round.code}?saved=${outcome.position}`,
      )
  }
}

/** Why a kept rating is refused for good – the client puts "Baum #n konnte nicht gespeichert werden:" in front. */
const RESEND_REFUSED: Record<Exclude<RefusedReason, 'paused'>, string> = {
  finished: 'Die Runde ist schon beendet.',
  tree_gone: TREE_GONE,
  moved: 'Der Organisator hat die Reihenfolge geändert. Bewerte ihn bitte noch einmal.',
  incomplete: INCOMPLETE,
}

/**
 * A rating the guest saved without network, sent once the phone is back online (all arguments
 * come from the browser's storage). Same checks and service call as saveRatingAction, but it
 * answers instead of redirecting: the guest may be on another page by now.
 */
export async function resendRatingAction(
  code: string,
  treeId: unknown,
  shownPosition: unknown,
  formData: unknown,
): Promise<ResendResult> {
  const round = await getRound(code).catch(lookupFailed)
  if (round === undefined) return { status: 'retry' }
  if (!round) return { status: 'rejected', message: 'Diese Runde gibt es nicht mehr.' }
  if (!(formData instanceof FormData)) return { status: 'rejected', message: INCOMPLETE }
  const outcome = await storeRating(round, treeId, shownPosition, formData)
  switch (outcome.kind) {
    case 'no_seat':
      return { status: 'rejected', message: 'Du bist in dieser Runde nicht mehr angemeldet.' }
    case 'refused':
      // Paused: the host will start again – keep it on the phone
      return outcome.reason === 'paused' ? { status: 'retry' } : { status: 'rejected', message: RESEND_REFUSED[outcome.reason] }
    case 'invalid':
      return { status: 'rejected', message: outcome.state?.message ?? INCOMPLETE }
    case 'failed':
      return { status: 'retry' }
    case 'saved':
      refresh(round.code)
      return { status: 'sent' }
  }
}

const OWN_TREE_REFUSED = {
  paused: 'Der Organisator hat kurz angehalten. Versuch es gleich nochmal.',
  finished: 'Die Runde ist schon beendet.',
  tree_gone: TREE_GONE,
}

/**
 * "Das ist mein Baum" (`own` true) and taking it back (false). Bound to the tree ID; the database checks the
 * status and that the tree belongs to the round. Answers instead of redirecting: the button shows the message.
 */
export async function setOwnTreeAction(code: string, treeId: unknown, own: unknown): Promise<ActionState> {
  const round = await requireRound(code)
  const participant = await getCurrentParticipant(round)
  if (!participant) return { message: 'Du bist in dieser Runde nicht mehr angemeldet.' }
  const id = idSchema.safeParse(treeId)
  if (!id.success || typeof own !== 'boolean') return { message: TREE_GONE }
  const sb = getSupabase()
  // An old tab: the mark is on another tree by now and stays there
  if (!own && (await getOwnTreeId(sb, round.id, participant.id)) !== id.data) {
    refresh(round.code)
    return
  }
  const result = await setOwnTree(sb, round.id, participant.id, own ? id.data : null)
  if (!result.ok) return { message: OWN_TREE_REFUSED[result.reason] }
  refresh(round.code)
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
