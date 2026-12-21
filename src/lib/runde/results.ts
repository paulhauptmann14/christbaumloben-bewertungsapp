import { SCALES, type Scale } from './presets'
import type { TreeDetails, TreeLike } from './display'

/** Each star on a bonus criterion adds this much to a guest's score. */
export const BONUS_PER_STAR = 0.1

export type ResultsInput = {
  trees: ({ id: string } & TreeLike)[]
  /** `bonus`: optional "Zusatzpunkte" – not needed for a complete rating, +BONUS_PER_STAR per star */
  criteria: { id: string; name: string; position: number; weight: number; bonus?: boolean }[]
  /** `beer` / `schnaps`: the guest's cumulative drinks at rating time (null/absent = not given) */
  ratings: {
    participantId: string
    treeId: string
    values: Record<string, number>
    beer?: number | null
    schnaps?: number | null
    /** Optional names of the drinks at this tree (null/absent = not given) */
    beerName?: string | null
    schnapsName?: string | null
    /** When the rating was first saved / last saved (ISO timestamps; absent in older callers and tests) */
    createdAt?: string
    updatedAt?: string
  }[]
}

export type TreeResult = {
  treeId: string
  position: number
  label: string
  name: string
  /** Mean of the guests' scores (main mean + bonus); can exceed 5 with bonus points */
  score: number | null
  /** Mean of the main scores without bonus; null when the round has no bonus criteria or no complete rating */
  baseScore: number | null
  /** Mean of the guests' bonus (score = baseScore + bonus); null like baseScore */
  bonus: number | null
  rank: number | null
  ratingCount: number
  criterionAverages: Record<string, number | null>
} & TreeDetails

export type Results = {
  criteria: { id: string; name: string; weight: number; bonus: boolean }[]
  /** Does the round have any bonus criterion? */
  hasBonus: boolean
  /** Ranked trees descending, then unrated ones by position. */
  trees: TreeResult[]
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const EPSILON = 1e-9

/**
 * Score per person for every complete rating (a value for each current MAIN criterion; bonus criteria are
 * optional). `base` = weighted mean of the main values (1–5), `bonus` = sum of the bonus stars × BONUS_PER_STAR
 * (missing = 0), `score` = base + bonus.
 */
export function completePersonScores(
  input: Pick<ResultsInput, 'criteria' | 'ratings'>,
): {
  participantId: string
  treeId: string
  score: number
  base: number
  bonus: number
  values: Record<string, number>
}[] {
  const main = input.criteria.filter((c) => !c.bonus)
  const bonusCriteria = input.criteria.filter((c) => c.bonus)
  const totalWeight = main.reduce((sum, c) => sum + c.weight, 0)
  // Weighted per person, so heavier criteria (e.g. taste) count more – equal weights give the plain mean
  return input.ratings
    .filter((r) => main.length > 0 && main.every((c) => Number.isFinite(r.values[c.id])))
    .map((r) => {
      const base = main.reduce((sum, c) => sum + r.values[c.id] * c.weight, 0) / totalWeight
      const bonus =
        bonusCriteria.reduce((sum, c) => sum + (Number.isFinite(r.values[c.id]) ? r.values[c.id] : 0), 0) * BONUS_PER_STAR
      return { participantId: r.participantId, treeId: r.treeId, values: r.values, base, bonus, score: base + bonus }
    })
}

export function computeResults(input: ResultsInput): Results {
  const criteria = [...input.criteria].sort((a, b) => a.position - b.position)
  const hasBonus = criteria.some((c) => c.bonus)
  // The shared completeness rule lives in completePersonScores; averages derive from the same rows
  const complete = completePersonScores({ criteria, ratings: input.ratings })

  const perTree: TreeResult[] = input.trees.map((w) => {
    const rs = complete.filter((r) => r.treeId === w.id)
    return {
      treeId: w.id,
      position: w.position,
      label: `Baum #${w.position}`,
      name: w.name,
      description: w.description,
      score: rs.length > 0 ? mean(rs.map((x) => x.score)) : null,
      baseScore: hasBonus && rs.length > 0 ? mean(rs.map((x) => x.base)) : null,
      bonus: hasBonus && rs.length > 0 ? mean(rs.map((x) => x.bonus)) : null,
      rank: null,
      ratingCount: rs.length,
      criterionAverages: Object.fromEntries(
        criteria.map((c) => [
          c.id,
          // Bonus values are optional: a guest who gave none counts as 0 among the complete ratings
          rs.length > 0 ? mean(rs.map((r) => (c.bonus ? (r.values[c.id] ?? 0) : r.values[c.id]))) : null,
        ]),
      ),
    }
  })

  const rated = perTree
    .filter((w) => w.score !== null)
    .sort((a, b) => b.score! - a.score! || a.position - b.position)
  rated.forEach((w, i) => {
    const prev = rated[i - 1]
    w.rank = prev && Math.abs(prev.score! - w.score!) < EPSILON ? prev.rank : i + 1
  })
  const unrated = perTree.filter((w) => w.score === null).sort((a, b) => a.position - b.position)

  return {
    criteria: criteria.map(({ id, name, weight, bonus }) => ({ id, name, weight, bonus: bonus === true })),
    hasBonus,
    trees: [...rated, ...unrated],
  }
}

/** Maps the 1–5 star average onto the rating system's scale (5, 20 or 100 points). */
export function toScale(score: number | null, scale: Scale): number | null {
  if (score === null) return null
  const { base, max } = SCALES[scale]
  return base + ((max - base) * score) / 5
}

/**
 * Removes floating point noise before rounding for display: an exact 4,15 can arrive as 4.1499999999999995 and
 * would show as "4,1" beside a tied tree with "4,2".
 */
export const withoutNoise = (value: number) => Math.round(value * 1e9) / 1e9

export function formatScore(value: number | null, scale: Scale = 'five'): string {
  if (value === null) return '–'
  const digits = SCALES[scale].decimals
  return withoutNoise(value).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** A 1–5 star average as the score in the round's rating system, e.g. "87" or "4,2". */
export const formatScaled = (score: number | null, scale: Scale) => formatScore(toScale(score, scale), scale)
