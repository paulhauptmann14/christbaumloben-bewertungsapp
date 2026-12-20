import { formatDate } from '@/lib/format-date'
import { computeAwards } from './awards'
import { SCALES, type Scale } from './presets'
import { cardText, fileSlug, truncate } from './ranking-card'
import { formatScaled, type Results } from './results'

/** Praise lines on the card: at most this many, each at most MAX_CARD_PRAISE characters (two lines on the image) */
export const MAX_CARD_PRAISE_LINES = 2
export const MAX_CARD_PRAISE = 110
const MAX_TITLE = 48
const MAX_NAME = 44
const MAX_AWARDS = 4
const FALLBACK_TITLE = 'Unser Christbaumloben'

/** View model of a tree's "Steckbrief" – one shareable image per tree, with its title photo. */
export type TreeCard = {
  title: string
  date: string
  /** Seed for the tree ring – same as in the app */
  position: number
  label: string
  name: string
  /** "Platz 2", "Platz 2 · gleichauf"; null for a tree nobody rated */
  place: string | null
  score: string
  /** "von 5", or "inkl. Zusatz" when the score has bonus points */
  scoreLabel: string
  /** Widest possible score – the ring sizes its text from it */
  maxScore: string
  ratings: string
  /** Titles of the tree's special awards */
  awards: string[]
  /** Praise without names, cleaned and short enough for the image */
  praise: string[]
}

type TreeCardMeta = { roundName: string; date: Date; position: number; praise: readonly string[] }

/** The first praise texts that fit; when none does, the shortest one, cut cleanly. */
function pickPraise(praise: readonly string[]): string[] {
  const clean = praise.map(cardText).filter((p) => p !== '')
  const fitting = clean.filter((p) => Array.from(p).length <= MAX_CARD_PRAISE).slice(0, MAX_CARD_PRAISE_LINES)
  if (fitting.length > 0 || clean.length === 0) return fitting
  const shortest = clean.reduce((a, b) => (Array.from(b).length < Array.from(a).length ? b : a))
  return [truncate(shortest, MAX_CARD_PRAISE)]
}

/** The Steckbrief of the tree with this number, or null when there is none. */
export function treeCard(results: Results, scale: Scale, meta: TreeCardMeta): TreeCard | null {
  const tree = results.trees.find((t) => t.position === meta.position)
  if (!tree) return null
  const tied = tree.rank !== null && results.trees.filter((t) => t.rank === tree.rank).length > 1
  const { max } = SCALES[scale]
  return {
    title: truncate(cardText(meta.roundName) || FALLBACK_TITLE, MAX_TITLE),
    date: formatDate(meta.date),
    position: tree.position,
    label: tree.label,
    name: truncate(cardText(tree.name) || tree.label, MAX_NAME),
    place: tree.rank === null ? null : `Platz ${tree.rank}${tied ? ' · gleichauf' : ''}`,
    score: tree.score === null ? '–' : formatScaled(tree.score, scale),
    scoreLabel: (tree.bonus ?? 0) > 0 ? 'inkl. Zusatz' : `von ${max}`,
    maxScore: formatScaled(5, scale),
    ratings:
      tree.ratingCount === 0 ? 'Noch keine Bewertung' : tree.ratingCount === 1 ? '1 Bewertung' : `${tree.ratingCount} Bewertungen`,
    awards: computeAwards(results)
      .filter((a) => a.treeIds.includes(tree.treeId))
      .slice(0, MAX_AWARDS)
      .map((a) => cardText(a.title)),
    praise: pickPraise(meta.praise),
  }
}

/** Address of a tree's Steckbrief image. */
export function treeCardUrl(code: string, position: number): string {
  return `/runde/${code}/ergebnis/baum/${position}/image`
}

/** "christbaumloben-bei-paul-baum-3.png" – ASCII only. */
export function treeCardFilename(roundName: string, position: number): string {
  return `${fileSlug(roundName) || 'christbaumloben'}-baum-${position}.png`
}
