import type { ResultsInput } from './results'

export type DrinkSummary = {
  /** Trees with at least one drink value, by position; averages over the ratings that have the value */
  trees: { position: number; name: string; beer: number | null; schnaps: number | null }[]
  /** Sum over all guests of each guest's highest count (the counts are cumulative) */
  total: { beer: number; schnaps: number }
  /** The viewer's own highest counts; null for no viewer or a viewer without any drink value */
  mine: { beer: number; schnaps: number } | null
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const given = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => typeof x === 'number')
const maxOrNull = (xs: number[]) => (xs.length > 0 ? Math.max(...xs) : null)

/**
 * Drink statistics for the results page. No names: per tree and overall figures, plus the viewer's own.
 * Null when no rating has a beer or schnaps count (e.g. old rounds).
 */
export function computeDrinks(input: ResultsInput, viewerId: string | null): DrinkSummary | null {
  const { ratings } = input
  if (!ratings.some((r) => typeof r.beer === 'number' || typeof r.schnaps === 'number')) return null

  const trees = [...input.trees]
    .sort((a, b) => a.position - b.position)
    .flatMap((t) => {
      const rs = ratings.filter((r) => r.treeId === t.id)
      const beer = given(rs.map((r) => r.beer))
      const schnaps = given(rs.map((r) => r.schnaps))
      if (beer.length === 0 && schnaps.length === 0) return []
      return [
        {
          position: t.position,
          name: t.name,
          beer: beer.length > 0 ? mean(beer) : null,
          schnaps: schnaps.length > 0 ? mean(schnaps) : null,
        },
      ]
    })

  // Highest count per guest and kind
  const peak = (id: string, kind: 'beer' | 'schnaps') =>
    maxOrNull(given(ratings.filter((r) => r.participantId === id).map((r) => r[kind])))
  const guests = [...new Set(ratings.map((r) => r.participantId))]
  const total = {
    beer: guests.reduce((sum, id) => sum + (peak(id, 'beer') ?? 0), 0),
    schnaps: guests.reduce((sum, id) => sum + (peak(id, 'schnaps') ?? 0), 0),
  }

  let mine: DrinkSummary['mine'] = null
  if (viewerId !== null) {
    const beer = peak(viewerId, 'beer')
    const schnaps = peak(viewerId, 'schnaps')
    if (beer !== null || schnaps !== null) mine = { beer: beer ?? 0, schnaps: schnaps ?? 0 }
  }
  return { trees, total, mine }
}
