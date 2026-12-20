import type { Sb } from '@/db/supabase'
import type { Database, Json } from '@/db/database.types'
import { PRESETS, type PresetKey } from '@/lib/runde/presets'
import type { Direction } from '@/lib/validation'
import { check, countOf, raise, unwrap, unwrapRequired } from './errors'

type CriterionRow = Database['public']['Tables']['rating_criteria']['Row']

export type Criterion = {
  id: string
  roundId: string
  name: string
  /** Stars are fixed 1–5 since the Christbaumloben; the columns are gone, the values stay for the callers */
  scaleMin: number
  scaleMax: number
  weight: number
  position: number
  /** Optional "Zusatzpunkte": each star adds a bit on top of the main score; not needed for a complete rating */
  bonus: boolean
}

export const toCriterion = (row: CriterionRow): Criterion => ({
  id: row.id,
  roundId: row.round_id,
  name: row.name,
  scaleMin: 1,
  scaleMax: 5,
  weight: row.weight,
  position: row.position,
  bonus: row.bonus,
})

export async function listCriteria(sb: Sb, roundId: string): Promise<Criterion[]> {
  const rows = unwrapRequired(
    await sb.from('rating_criteria').select('*').eq('round_id', roundId).order('position', { ascending: true }),
  )
  return rows.map(toCriterion)
}

/** Main criteria only: bonus criteria are optional and don't count for a complete rating. */
export async function countCriteria(sb: Sb, roundId: string): Promise<number> {
  return countOf(
    await sb
      .from('rating_criteria')
      .select('id', { count: 'exact', head: true })
      .eq('round_id', roundId)
      .eq('bonus', false),
  )
}

/** A preset's criteria as the JSON the SQL functions take (names, weights, bonus flag; positions follow the order). */
export const presetCriteriaJson = (preset: PresetKey): Json =>
  PRESETS[preset].criteria.map((c) => ({
    name: c.name,
    weight: c.weight,
    bonus: 'bonus' in c && c.bonus === true,
  }))

/** Ratings of all guests of the round – while there are any, the rating system can't be switched. */
export async function countRoundRatings(sb: Sb, roundId: string): Promise<number> {
  return countOf(
    await sb
      .from('rating')
      .select('id, participant!inner(round_id)', { count: 'exact', head: true })
      .eq('participant.round_id', roundId),
  )
}

/**
 * Switches the rating system: replaces ALL criteria with the preset's (stars are fixed 1–5, so there is no
 * scale to set). Setup only (StructureLockedError otherwise) and only while nobody has rated – replacing
 * the criteria would delete rating values via cascade. Check and change run in one SQL function with the
 * round row locked.
 */
export async function applyPreset(
  sb: Sb,
  roundId: string,
  preset: PresetKey,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error } = await sb.rpc('apply_preset', { p_round_id: roundId, p_criteria: presetCriteriaJson(preset) })
  if (error) raise(error)
  const result = data as { ok: true } | { ok: false; reason: string }
  return result.ok ? { ok: true } : { ok: false, reason: result.reason }
}

export async function addCriterion(sb: Sb, roundId: string, name: string, bonus = false): Promise<Criterion> {
  return toCriterion(
    unwrapRequired(await sb.rpc('add_criterion', { p_round_id: roundId, p_name: name, p_bonus: bonus })),
  )
}

export async function renameCriterion(sb: Sb, roundId: string, criterionId: string, name: string) {
  check(await sb.from('rating_criteria').update({ name }).eq('id', criterionId).eq('round_id', roundId))
}

/** How much a main criterion counts. Bonus criteria keep their weight (they add stars × 0,1 instead). */
export async function setCriterionWeight(sb: Sb, roundId: string, criterionId: string, weight: number) {
  check(
    await sb
      .from('rating_criteria')
      .update({ weight })
      .eq('id', criterionId)
      .eq('round_id', roundId)
      .eq('bonus', false),
  )
}

export async function deleteCriterion(
  sb: Sb,
  roundId: string,
  criterionId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error } = await sb.rpc('delete_criterion', { p_round_id: roundId, p_criterion_id: criterionId })
  if (error) raise(error)
  const result = data as { ok: true } | { ok: false; reason: string }
  return result.ok ? { ok: true } : { ok: false, reason: result.reason }
}

export async function moveCriterion(
  sb: Sb,
  roundId: string,
  criterionId: string,
  direction: Direction,
): Promise<void> {
  unwrap(await sb.rpc('move_criterion', { p_round_id: roundId, p_criterion_id: criterionId, p_direction: direction }))
}
