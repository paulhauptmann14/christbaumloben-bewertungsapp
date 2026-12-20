import { computeAwards } from './awards'
import type { DrinkSummary } from './drinks'
import { fileSlug } from './ranking-card'
import type { Results } from './results'

const SEPARATOR = ';'
const NEWLINE = '\r\n'
/** Excel reads a UTF-8 file as UTF-8 only with a byte order mark */
const BOM = '\uFEFF'

/** A spreadsheet would run a cell that starts like this as a formula (CSV injection) */
const FORMULA_START = /^[=+\-@\t\r]/

/** One CSV cell: formulas neutralised with a leading apostrophe, quoted when it holds a separator, quote or line break. */
export function csvField(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** "4,35" – two decimals with a comma, no thousands separator; empty for no value */
const decimal = (value: number | null | undefined) =>
  value === null || value === undefined
    ? ''
    : value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false })

/**
 * The results as a CSV for spreadsheets (German Excel: semicolons, decimal commas, UTF-8 with BOM). One row per
 * tree in ranking order. Group figures only – no guest names, no values of single guests.
 */
export function resultsCsv(results: Results, drinks: DrinkSummary | null): string {
  const main = results.criteria.filter((c) => !c.bonus)
  const drinksOf = new Map((drinks?.trees ?? []).map((t) => [t.position, t]))
  const awards = computeAwards(results)

  const header = [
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
  ]
  const rows = results.trees.map((tree) => {
    const drink = drinksOf.get(tree.position)
    return [
      tree.rank === null ? '' : String(tree.rank),
      String(tree.position),
      tree.name,
      decimal(tree.score),
      results.hasBonus ? decimal(tree.bonus) : '',
      String(tree.ratingCount),
      ...main.map((c) => decimal(tree.criterionAverages[c.id])),
      decimal(drink?.beer),
      decimal(drink?.schnaps),
      (drink?.beerNames ?? []).join(', '),
      (drink?.schnapsNames ?? []).join(', '),
      awards
        .filter((a) => a.treeIds.includes(tree.treeId))
        .map((a) => a.title)
        .join(', '),
    ]
  })
  return BOM + [header, ...rows].map((cells) => cells.map(csvField).join(SEPARATOR) + NEWLINE).join('')
}

/** "christbaumloben-bei-paul-ergebnis.csv" – ASCII only, safe in the download header. */
export function resultsCsvFilename(roundName: string): string {
  return `${fileSlug(roundName) || 'christbaumloben'}-ergebnis.csv`
}
