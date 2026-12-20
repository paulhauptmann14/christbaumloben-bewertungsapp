import { describe, expect, it } from 'vitest'
import { computeDrinks } from './drinks'
import { computeResults, type ResultsInput } from './results'
import { csvField, resultsCsv, resultsCsvFilename } from './results-csv'

const input: ResultsInput = {
  trees: [
    { id: 'a', position: 1, name: 'Familie Huber', description: null },
    { id: 'b', position: 2, name: '=HYPERLINK("http://x")', description: null },
    { id: 'c', position: 3, name: 'Omas Baum; "der Schönste"\nim Dorf', description: null },
  ],
  criteria: [
    { id: 'c1', name: 'Nadeldichte', position: 1, weight: 1 },
    { id: 'c2', name: 'Gesamteindruck', position: 2, weight: 1 },
    { id: 'x', name: 'Extras', position: 3, weight: 1, bonus: true },
  ],
  ratings: [
    { participantId: 'p1', treeId: 'a', values: { c1: 5, c2: 4, x: 2 }, beer: 2, schnaps: 1, beerName: 'Helles' },
    { participantId: 'p2', treeId: 'a', values: { c1: 4, c2: 4 }, beer: 3, schnapsName: 'Williams' },
    { participantId: 'p1', treeId: 'b', values: { c1: 2, c2: 3 } },
    { participantId: 'p2', treeId: 'b', values: { c1: 3, c2: 3 } },
  ],
}

const csv = () => {
  const results = computeResults(input)
  return resultsCsv(results, computeDrinks(input, null))
}
const lines = (text: string) => text.replace(/^\uFEFF/, '').split('\r\n')

describe('resultsCsv', () => {
  it('starts with a BOM and a header row, separated by semicolons', () => {
    const text = csv()
    expect(text.startsWith('\uFEFF')).toBe(true)
    expect(lines(text)[0]).toBe(
      'Platz;Baum #;Baumbesitzer;Note;Zusatz;Bewertungen;Ø Nadeldichte;Ø Gesamteindruck;Ø Bier;Ø Schnaps;Biersorten;Schnapssorten;Sonderpreise',
    )
  })

  it('has one row per tree in ranking order, with German decimal commas', () => {
    const rows = lines(csv())
    expect(rows).toHaveLength(5)
    // (4,5 + 4) / 2 + bonus (0,2 + 0) / 2 = 4,35
    expect(rows[1]).toBe('1;1;Familie Huber;4,35;0,10;2;4,50;4,00;2,50;1,00;Helles;Williams;Dichtestes Nadelkleid, Bester in Extras')
    expect(rows[3]).toBe(';3;"Omas Baum; ""der Schönste""\nim Dorf";;;0;;;;;;;')
    expect(rows[4]).toBe('')
  })

  it('neutralises formulas in text cells', () => {
    expect(lines(csv())[2]).toBe(`2;2;"'=HYPERLINK(""http://x"")";2,75;0,00;2;2,50;3,00;;;;;`)
  })

  it('leaves the bonus column empty in rounds without bonus criteria, and drinks empty without any', () => {
    const plain = { ...input, criteria: input.criteria.filter((c) => !c.bonus), ratings: [input.ratings[2]] }
    const text = resultsCsv(computeResults(plain), computeDrinks(plain, null))
    expect(lines(text)[1]).toBe(`1;2;"'=HYPERLINK(""http://x"")";2,50;;1;2,00;3,00;;;;;`)
  })
})

describe('csvField', () => {
  it('quotes separators, quotes and line breaks', () => {
    expect(csvField('a;b')).toBe('"a;b"')
    expect(csvField('Er sagte "Hallo"')).toBe('"Er sagte ""Hallo"""')
    expect(csvField('a\r\nb')).toBe('"a\r\nb"')
    expect(csvField('Familie Huber')).toBe('Familie Huber')
  })

  it.each(['=1+1', '+49 170', '-2', '@SUM(A1)', '\tx', '\rx'])('neutralises a leading formula character (%j)', (value) => {
    expect(csvField(value).replace(/^"/, '').startsWith(`'`)).toBe(true)
  })
})

describe('resultsCsvFilename', () => {
  it('is an ASCII slug of the round name', () => {
    expect(resultsCsvFilename('Christbaumloben bei Paul')).toBe('christbaumloben-bei-paul-ergebnis.csv')
    expect(resultsCsvFilename('"; rm -rf /')).toBe('rm-rf-ergebnis.csv')
    expect(resultsCsvFilename('🎄')).toBe('christbaumloben-ergebnis.csv')
  })
})
