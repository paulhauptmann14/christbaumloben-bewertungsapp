import type { Results } from './results'

/** A tree needs this many complete ratings to compete for a special award. */
export const MIN_AWARD_RATINGS = 2
/** The overall impression already decides the ranking – no extra prize for it. */
const NO_AWARD_CRITERION = 'gesamteindruck'
const EPSILON = 1e-9

/** Fixed titles by criterion name; any other criterion becomes "Bester in {Name}". */
export const AWARD_TITLES: Record<string, string> = {
  'Wuchs & Form': 'Bester Wuchs',
  Schmuck: 'Schönster Schmuck',
  Beleuchtung: 'Hellster Glanz',
  Spitze: 'Schönste Spitze',
  'Schnaps des Hauses': 'Bester Schnaps',
}

export type Award = { criterionId: string; title: string; treeIds: string[]; average: number }

const normalize = (name: string) => name.trim().toLowerCase()
const TITLES_BY_NAME = new Map(Object.entries(AWARD_TITLES).map(([name, title]) => [normalize(name), title]))

/**
 * One special award per criterion (except "Gesamteindruck"): the tree(s) with the highest average,
 * counting only trees with at least MIN_AWARD_RATINGS ratings. A tie shares the award; a criterion
 * without an eligible tree has none. In the order of the criteria.
 */
export function computeAwards(results: Results): Award[] {
  const eligible = results.trees.filter((t) => t.ratingCount >= MIN_AWARD_RATINGS)
  return results.criteria.flatMap((criterion): Award[] => {
    if (normalize(criterion.name) === NO_AWARD_CRITERION) return []
    const scored = eligible.flatMap((t) => {
      const average = t.criterionAverages[criterion.id]
      return average === null || average === undefined ? [] : [{ treeId: t.treeId, position: t.position, average }]
    })
    if (scored.length === 0) return []
    const best = Math.max(...scored.map((s) => s.average))
    const winners = scored.filter((s) => best - s.average < EPSILON).sort((a, b) => a.position - b.position)
    return [
      {
        criterionId: criterion.id,
        title: TITLES_BY_NAME.get(normalize(criterion.name)) ?? `Bester in ${criterion.name.trim()}`,
        treeIds: winners.map((w) => w.treeId),
        average: best,
      },
    ]
  })
}
