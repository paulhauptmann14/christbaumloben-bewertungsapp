import type { ResultsInput } from './results'

export type DrinkSummary = {
  /**
   * Trees with at least one drink value or name, by position; averages over the ratings that have the value.
   * Names: distinct per tree (trimmed, case-insensitive, first spelling, first occurrence), never with guests.
   */
  trees: {
    position: number
    name: string
    beer: number | null
    schnaps: number | null
    beerNames: string[]
    schnapsNames: string[]
  }[]
  /** Sum over all guests of each guest's highest count (the counts are cumulative) */
  /** Null when nobody counted drinks (only names were given) */
  total: { beer: number; schnaps: number } | null
  /** The viewer's own highest counts; null for no viewer or a viewer without any drink value */
  mine: { beer: number; schnaps: number } | null
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const given = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => typeof x === 'number')
/** Distinct non-empty names: trimmed, compared case-insensitively, first spelling kept, in order of appearance */
function distinctNames(xs: (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const x of xs) {
    const name = x?.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    names.push(name)
  }
  return names
}
const maxOrNull = (xs: number[]) => (xs.length > 0 ? Math.max(...xs) : null)

/**
 * Drink statistics for the results page. No names: per tree and overall figures, plus the viewer's own.
 * Null when no rating has a beer or schnaps count or name (e.g. old rounds).
 */
export function computeDrinks(input: ResultsInput, viewerId: string | null): DrinkSummary | null {
  const { ratings } = input
  const hasDrink = (r: ResultsInput['ratings'][number]) =>
    typeof r.beer === 'number' || typeof r.schnaps === 'number' || !!r.beerName?.trim() || !!r.schnapsName?.trim()
  if (!ratings.some(hasDrink)) return null

  const trees = [...input.trees]
    .sort((a, b) => a.position - b.position)
    .flatMap((t) => {
      const rs = ratings.filter((r) => r.treeId === t.id)
      const beer = given(rs.map((r) => r.beer))
      const schnaps = given(rs.map((r) => r.schnaps))
      const beerNames = distinctNames(rs.map((r) => r.beerName))
      const schnapsNames = distinctNames(rs.map((r) => r.schnapsName))
      if (beer.length === 0 && schnaps.length === 0 && beerNames.length === 0 && schnapsNames.length === 0) return []
      return [
        {
          position: t.position,
          name: t.name,
          beer: beer.length > 0 ? mean(beer) : null,
          schnaps: schnaps.length > 0 ? mean(schnaps) : null,
          beerNames,
          schnapsNames,
        },
      ]
    })

  // Highest count per guest and kind
  const peak = (id: string, kind: 'beer' | 'schnaps') =>
    maxOrNull(given(ratings.filter((r) => r.participantId === id).map((r) => r[kind])))
  const guests = [...new Set(ratings.map((r) => r.participantId))]
  const counted = ratings.some((r) => r.beer != null || r.schnaps != null)
  const total = counted
    ? {
        beer: guests.reduce((sum, id) => sum + (peak(id, 'beer') ?? 0), 0),
        schnaps: guests.reduce((sum, id) => sum + (peak(id, 'schnaps') ?? 0), 0),
      }
    : null

  let mine: DrinkSummary['mine'] = null
  if (viewerId !== null) {
    const beer = peak(viewerId, 'beer')
    const schnaps = peak(viewerId, 'schnaps')
    if (beer !== null || schnaps !== null) mine = { beer: beer ?? 0, schnaps: schnaps ?? 0 }
  }
  return { trees, total, mine }
}
