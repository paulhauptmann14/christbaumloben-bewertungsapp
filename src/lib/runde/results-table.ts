import { computeAwards } from './awards'
import type { DrinkSummary } from './drinks'
import type { Results } from './results'

/**
 * `score`: shown with two decimals, everything else as it is. null = empty cell.
 */
export type TableCell = { kind: 'text'; value: string } | { kind: 'count' | 'score'; value: number | null }

const text = (value: string): TableCell => ({ kind: 'text', value })
const count = (value: number | null): TableCell => ({ kind: 'count', value })
const score = (value: number | null | undefined): TableCell => ({ kind: 'score', value: value ?? null })

/**
 * The ranking as a table for the exports (CSV, Excel): one row per tree in ranking order. Group figures only –
 * no guest names, no values of single guests.
 */
export function resultsTable(results: Results, drinks: DrinkSummary | null): { header: string[]; rows: TableCell[][] } {
  const main = results.criteria.filter((c) => !c.bonus)
  const drinksOf = new Map((drinks?.trees ?? []).map((t) => [t.position, t]))
  const awards = computeAwards(results)

  return {
    header: [
      'Platz',
      'Baum #',
      'Baumbesitzer',
      'Note',
      'Zusatz',
      'Bewertungen',
      ...main.map((c) => `Ø ${c.name}`),
      'Ø Bier',
      'Ø Schnaps',
      'Biersorten',
      'Schnapssorten',
      'Sonderpreise',
    ],
    rows: results.trees.map((tree) => {
      const drink = drinksOf.get(tree.position)
      return [
        count(tree.rank),
        count(tree.position),
        text(tree.name),
        score(tree.score),
        score(results.hasBonus ? tree.bonus : null),
        count(tree.ratingCount),
        ...main.map((c) => score(tree.criterionAverages[c.id])),
        score(drink?.beer),
        score(drink?.schnaps),
        text((drink?.beerNames ?? []).join(', ')),
        text((drink?.schnapsNames ?? []).join(', ')),
        text(
          awards
            .filter((a) => a.treeIds.includes(tree.treeId))
            .map((a) => a.title)
            .join(', '),
        ),
      ]
    }),
  }
}
