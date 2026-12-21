import type { DrinkSummary } from './drinks'
import { fileSlug } from './ranking-card'
import { withoutNoise, type Results } from './results'
import { resultsTable, type TableCell } from './results-table'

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
const decimal = (value: number) =>
  withoutNoise(value).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false })

/**
 * The results as a CSV for spreadsheets (German Excel: semicolons, decimal commas, UTF-8 with BOM). One row per
 * tree in ranking order. Group figures only – no guest names, no values of single guests.
 */
export function resultsCsv(results: Results, drinks: DrinkSummary | null): string {
  const { header, rows } = resultsTable(results, drinks)
  const cell = ({ kind, value }: TableCell) =>
    typeof value === 'number' ? (kind === 'score' ? decimal(value) : String(value)) : (value ?? '')
  return BOM + [header, ...rows.map((row) => row.map(cell))].map((cells) => cells.map(csvField).join(SEPARATOR) + NEWLINE).join('')
}

/** "christbaumloben-bei-paul-ergebnis.csv" – ASCII only, safe in the download header. */
export function resultsCsvFilename(roundName: string): string {
  return `${fileSlug(roundName) || 'christbaumloben'}-ergebnis.csv`
}
