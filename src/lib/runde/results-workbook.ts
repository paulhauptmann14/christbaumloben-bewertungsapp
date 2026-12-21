import type { Row, Sheet } from 'write-excel-file/universal'
import writeExcelFile from 'write-excel-file/universal'
import { computeAwards } from './awards'
import { computeDrinks } from './drinks'
import { fileSlug } from './ranking-card'
import type { Results, ResultsInput } from './results'
import { resultsTable } from './results-table'
import type { Stats } from './stats'
import { titleDetail } from './stats-text'

type WorkbookSheet = Sheet<Blob> & { sheet: string; data: Row[] }

const SCORE_FORMAT = '0.00'
/** Not allowed in XML 1.0 – one of them in a name would make Excel call the whole file damaged */
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g

const head = (labels: string[]): Row => labels.map((value) => ({ value, type: String, fontWeight: 'bold' as const, wrap: true }))
/** Explicit type: a name like "=1+1" stays text and is never a formula */
const text = (value: string) => ({ value: value.replace(CONTROL, ''), type: String, wrap: true, alignVertical: 'top' as const })
const count = (value: number) => ({ value, type: Number, alignVertical: 'top' as const })
const score = (value: number) => ({ value, type: Number, format: SCORE_FORMAT, alignVertical: 'top' as const })
const widths = (...columns: number[]) => columns.map((width) => ({ width }))

/**
 * The results as sheets of an Excel file. `praise` and `stats` only exist once the round is finished; before
 * that the file holds the ranking so far. Guest names only as title holders, like on the results page.
 */
export function resultsWorkbook({
  input,
  results,
  praise,
  stats,
}: {
  input: ResultsInput
  results: Results
  praise?: Record<string, string[]>
  stats?: Stats | null
}): WorkbookSheet[] {
  const table = resultsTable(results, computeDrinks(input, null))
  const sheets: WorkbookSheet[] = [
    {
      sheet: 'Rangliste',
      data: [
        head(table.header),
        ...table.rows.map((row) =>
          row.map((cell) => {
            if (cell.value === null || cell.value === '') return null
            if (cell.kind === 'text') return text(cell.value)
            return cell.kind === 'score' ? score(cell.value) : count(cell.value)
          }),
        ),
      ],
      columns: table.header.map((label) => ({
        width: label === 'Baumbesitzer' || label.endsWith('sorten') || label === 'Sonderpreise' ? 28 : Math.max(13, label.length + 3),
      })),
      orientation: 'landscape',
      stickyRowsCount: 1,
    },
  ]
  if (!praise) return sheets

  const treeOf = new Map(results.trees.map((t) => [t.treeId, t]))
  const awards = computeAwards(results)
  if (awards.length > 0) {
    sheets.push({
      sheet: 'Sonderpreise',
      data: [
        head(['Preis', 'Baum #', 'Baumbesitzer', 'Ø Sterne']),
        // A shared award has a row per tree
        ...awards.flatMap((a) =>
          a.treeIds.map((id) => [text(a.title), count(treeOf.get(id)!.position), text(treeOf.get(id)!.name), score(a.average)]),
        ),
      ],
      columns: widths(30, 10, 30, 12),
      stickyRowsCount: 1,
    })
  }

  const byPosition = [...results.trees].sort((a, b) => a.position - b.position)
  const lines = byPosition.flatMap((t) => (praise[t.treeId] ?? []).map((line) => [count(t.position), text(t.name), text(line)]))
  if (lines.length > 0) {
    sheets.push({ sheet: 'Lob', data: [head(['Baum #', 'Baumbesitzer', 'Lob']), ...lines], columns: widths(10, 30, 80), stickyRowsCount: 1 })
  }

  if (stats && stats.ratingCount > 0) {
    const titles = [
      ...stats.guestTitles.map((t) => [text(t.title), text(t.names.join(', ')), text(titleDetail(t))]),
      ...stats.treeTitles.map((t) => [text(t.title), text(t.trees.map((x) => `#${x.position} ${x.name}`).join(', ')), text(titleDetail(t))]),
    ]
    sheets.push({
      sheet: 'Zahlen',
      data: [
        ...(titles.length > 0 ? [head(['Titel', 'Wer', 'Wert']), ...titles, []] : []),
        head(['Sterne', 'Wie oft vergeben']),
        ...stats.starDistribution.map((s) => [count(s.stars), count(s.count)]),
        [],
        head(['Noten je Baum', 'Niedrigste', 'Schnitt', 'Höchste']),
        ...stats.treeRanges.map((t) => [text(`#${t.position} ${t.name}`), score(t.min), score(t.mean), score(t.max)]),
      ],
      columns: widths(30, 30, 24, 12),
    })
  }
  return sheets
}

export async function workbookFile(sheets: WorkbookSheet[]): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await writeExcelFile(sheets).toArrayBuffer())
}

/** "christbaumloben-bei-paul-ergebnis.xlsx" – ASCII only, safe in the download header. */
export const workbookFilename = (roundName: string) => `${fileSlug(roundName) || 'christbaumloben'}-ergebnis.xlsx`
