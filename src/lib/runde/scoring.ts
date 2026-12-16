import { SCALES, type Scale } from './presets'
import { BONUS_PER_STAR } from './results'

type Scoring = {
  max: number
  /** Points every tree starts with (Parker: 50) */
  base: number
  equalWeights: boolean
  /** points = the criterion's maximum in this round; share = its part of the criteria points */
  criteria: { name: string; points: number; share: number }[]
  /** Optional bonus criteria on top of the score (each star adds `perStar`, `max` for all of them); null without */
  bonus: { names: string[]; perStar: number; max: number } | null
}

/** What each criterion is worth – mirrors computeResults() + toScale(), for explaining the score. */
export function scoring(
  scale: Scale,
  allCriteria: readonly { name: string; weight: number; bonus?: boolean }[],
): Scoring {
  const { base, max } = SCALES[scale]
  const criteria = allCriteria.filter((c) => !c.bonus)
  const bonusNames = allCriteria.filter((c) => c.bonus).map((c) => c.name)
  const total = criteria.reduce((sum, c) => sum + c.weight, 0)
  return {
    max,
    base,
    equalWeights: criteria.every((c) => c.weight === criteria[0]?.weight),
    criteria: criteria.map((c) => ({
      name: c.name,
      share: total ? c.weight / total : 0,
      points: total ? ((max - base) * c.weight) / total : 0,
    })),
    bonus:
      bonusNames.length > 0
        ? {
            names: bonusNames,
            perStar: BONUS_PER_STAR,
            // 5 stars per bonus criterion; rounded against float noise (10 × 0.1)
            max: Math.round(bonusNames.length * 5 * BONUS_PER_STAR * 100) / 100,
          }
        : null,
  }
}

export const formatPoints = (value: number) => value.toLocaleString('de-DE', { maximumFractionDigits: 1 })
