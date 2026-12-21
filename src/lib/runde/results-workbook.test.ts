import { strFromU8, unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { computeResults, type ResultsInput } from './results'
import { resultsWorkbook, workbookFile } from './results-workbook'
import { computeStats } from './stats'

const input: ResultsInput = {
  trees: [
    { id: 'a', position: 1, name: 'Familie Huber', description: null },
    { id: 'b', position: 2, name: '=1+1\u0001 <&>', description: null },
  ],
  criteria: [{ id: 'c1', name: 'Schmuck', position: 1, weight: 1 }],
  ratings: [
    { participantId: 'p1', treeId: 'a', values: { c1: 5 } },
    { participantId: 'p2', treeId: 'a', values: { c1: 4 } },
    { participantId: 'p1', treeId: 'b', values: { c1: 2 } },
    { participantId: 'p2', treeId: 'b', values: { c1: 2 } },
  ],
}
const results = computeResults(input)
const praise = { a: ['Wunderbar', 'So schön'] }
const stats = computeStats(input, results, { p1: 'Anna', p2: 'Ben' })
const values = (rows: unknown[][]) => rows.map((row) => row.map((c) => (c as { value?: unknown } | null)?.value ?? null))

it('has a sheet each for ranking, awards, praise and numbers once finished', () => {
  const sheets = resultsWorkbook({ input, results, praise, stats })
  expect(sheets.map((s) => s.sheet)).toEqual(['Rangliste', 'Sonderpreise', 'Lob', 'Zahlen'])
  expect(values(sheets[0].data)[1].slice(0, 4)).toEqual([1, 1, 'Familie Huber', 4.5])
  expect(values(sheets[1].data)[1]).toEqual(['Schönster Schmuck', 1, 'Familie Huber', 4.5])
  expect(values(sheets[2].data).slice(1)).toEqual([
    [1, 'Familie Huber', 'Wunderbar'],
    [1, 'Familie Huber', 'So schön'],
  ])
  expect(values(sheets[3].data)).toContainEqual(['Strengster Juror', 'Ben', 'Ø 3,0 Sterne'])
})

it('leaves out what is only shown at the end while the round runs', () => {
  expect(resultsWorkbook({ input, results }).map((s) => s.sheet)).toEqual(['Rangliste'])
})

it('writes a valid xlsx: text stays text, no control characters', async () => {
  const files = unzipSync(await workbookFile(resultsWorkbook({ input, results, praise, stats })))
  expect(Object.keys(files)).toContain('xl/workbook.xml')
  const xml = Object.entries(files).filter(([name]) => name.endsWith('.xml')).map(([, data]) => strFromU8(data)).join('\n')
  expect(xml).toContain('=1+1 &lt;&amp;&gt;')
  expect(xml).not.toContain('<f>')
  expect(xml).not.toContain('\u0001')
})
