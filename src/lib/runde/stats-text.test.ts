import { expect, it } from 'vitest'
import { chartSummaries, titleDetail } from './stats-text'
import type { Stats } from './stats'

const stats: Stats = {
  guestTitles: [],
  treeTitles: [],
  ratingCount: 3,
  starDistribution: [1, 2, 3, 4, 5].map((stars) => ({ stars, count: stars === 4 ? 2 : stars === 1 ? 1 : 0 })),
  criterionAverages: [
    { id: 'c1', name: 'Wuchs', average: 4 },
    { id: 'c2', name: 'Schmuck', average: null },
  ],
  treeRanges: [{ position: 2, name: 'Familie Meier', rank: 1, min: 3, max: 5, mean: 4.25 }],
  drinksTimeline: [
    { time: Date.parse('2026-12-20T20:05:00Z'), beer: 0, schnaps: 0 },
    { time: Date.parse('2026-12-20T21:30:00Z'), beer: 3, schnaps: 1 },
  ],
}

it('describes every chart as text for screen readers', () => {
  const s = chartSummaries(stats)
  expect(s.stars).toBe('Verteilung aller Sterne: 1 Stern 1-mal, 2 Sterne 0-mal, 3 Sterne 0-mal, 4 Sterne 2-mal, 5 Sterne 0-mal.')
  expect(s.criteria).toBe('Durchschnitt je Kriterium: Wuchs 4,0 Sterne, Schmuck –.')
  expect(s.ranges).toBe('Noten je Baum nach Platz, von der niedrigsten bis zur höchsten: Platz 1, Baum #2 Familie Meier: 3,0 bis 5,0, Schnitt 4,3.')
  expect(s.drinks).toBe('Getränke zusammen im Lauf des Abends: von 21:05 Uhr bis 22:30 Uhr auf 3 Bier und 1 Schnaps.')
})

it('has no drinks summary without a timeline', () => {
  expect(chartSummaries({ ...stats, drinksTimeline: null }).drinks).toBeNull()
})

it('writes the detail line of each title', () => {
  expect(titleDetail({ key: 'strictest', title: '', names: [], value: 2.46 })).toBe('Ø 2,5 Sterne')
  expect(titleDetail({ key: 'fastest', title: '', names: [], value: Date.parse('2026-12-20T20:20:00Z') })).toBe('fertig um 21:20 Uhr')
  expect(titleDetail({ key: 'thirstiest', title: '', names: [], value: 1 })).toBe('1 Getränk')
  expect(titleDetail({ key: 'thirstiest', title: '', names: [], value: 7 })).toBe('7 Getränke')
  expect(titleDetail({ key: 'discussed', title: '', trees: [], value: 4 })).toBe('Noten 4,0 auseinander')
  expect(titleDetail({ key: 'unanimous', title: '', trees: [], value: 0 })).toBe('Noten 0,0 auseinander')
  expect(titleDetail({ key: 'beeriest', title: '', trees: [], value: 2.5 })).toBe('Ø 2,5 Bier pro Gast hier getrunken')
})
