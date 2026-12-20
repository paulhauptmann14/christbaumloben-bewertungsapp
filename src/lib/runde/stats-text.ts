import { formatTime } from '@/lib/format-date'
import { formatScore } from './results'
import type { GuestTitle, Stats, TreeTitle } from './stats'

const stars = (n: number) => (n === 1 ? '1 Stern' : `${n} Sterne`)
const count = (n: number) => n.toLocaleString('de-DE')

/** Text versions of the charts – the charts themselves are images to screen readers. */
export function chartSummaries(stats: Stats): { stars: string; criteria: string; ranges: string; drinks: string | null } {
  const timeline = stats.drinksTimeline
  const last = timeline?.at(-1)
  return {
    stars: `Verteilung aller Sterne: ${stats.starDistribution.map((b) => `${stars(b.stars)} ${count(b.count)}-mal`).join(', ')}.`,
    criteria: `Durchschnitt je Kriterium: ${stats.criterionAverages
      .map((c) => `${c.name} ${c.average === null ? '–' : `${formatScore(c.average)} Sterne`}`)
      .join(', ')}.`,
    ranges: `Noten je Baum nach Platz, von der niedrigsten bis zur höchsten: ${stats.treeRanges
      .map((t) => `Platz ${t.rank}, Baum #${t.position} ${t.name}: ${formatScore(t.min)} bis ${formatScore(t.max)}, Schnitt ${formatScore(t.mean)}`)
      .join('; ')}.`,
    drinks:
      timeline && last
        ? `Getränke zusammen im Lauf des Abends: von ${formatTime(timeline[0].time)} Uhr bis ${formatTime(last.time)} Uhr auf ${count(last.beer)} Bier und ${count(last.schnaps)} Schnaps.`
        : null,
  }
}

/** The small line under a title: "Ø 2,5 Sterne", "fertig um 21:20 Uhr" … */
export function titleDetail(title: GuestTitle | TreeTitle): string {
  switch (title.key) {
    case 'strictest':
    case 'generous':
      return `Ø ${formatScore(title.value)} Sterne`
    case 'fastest':
      return `fertig um ${formatTime(title.value)} Uhr`
    case 'thirstiest':
      return title.value === 1 ? '1 Getränk' : `${count(title.value)} Getränke`
    case 'discussed':
    case 'unanimous':
      return `Noten ${formatScore(title.value)} auseinander`
    case 'beeriest':
      return `Ø ${formatScore(title.value)} Bier pro Gast hier getrunken`
  }
}
