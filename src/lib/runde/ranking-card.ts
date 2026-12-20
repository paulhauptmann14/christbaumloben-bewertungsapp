import { formatDate } from '@/lib/format-date'
import { computeAwards } from './awards'
import { SCALES, SCALE_LABELS, type Scale } from './presets'
import { formatScaled, formatScore, type Results, type TreeResult } from './results'

/** Rows below the podium on image 1 */
export const PODIUM_ROWS = 7
/** Rows on a follow-up image */
export const CONTINUATION_ROWS = 14
/** Up to this many trees fit on one image (podium + PODIUM_ROWS) */
const SINGLE_IMAGE_TREES = 10
const PODIUM_SIZE = 3
const UNRATED_SCORE = '–'
const SEPARATOR = ' · '
const MAX_TITLE = 48
const MAX_SLUG = 60
const FALLBACK_TITLE = 'Unser Christbaumloben'
/** Label above the podium */
export const PODIUM_HEADING = 'Schönster Baum'
/** Special awards that fit under the podium; the full sheet (4+ rows) has no room for them */
const MAX_CARD_AWARDS: Record<RankingCardLayout, number> = { stacked: 5, roomy: 3, compact: 0 }
const MAX_AWARD_NAMES = 30

/**
 * stacked: up to 3 trees, podium one below the other; roomy: up to 3 rows below a large podium;
 * compact: the full sheet. Few trees fill the sheet instead of floating in the middle.
 */
export type RankingCardLayout = 'stacked' | 'roomy' | 'compact'

type Budget = { name: number }
/** Characters per podium slot (winner, runners-up), so the image never has to clamp a name (two lines on the podium). */
const PODIUM_BUDGET: Record<RankingCardLayout, readonly [Budget, Budget]> = {
  stacked: [{ name: 38 }, { name: 44 }],
  roomy: [{ name: 38 }, { name: 26 }],
  compact: [{ name: 44 }, { name: 30 }],
}
export const MAX_ROW_NAME = 38
/** A word break further back than this is not worth it – cut inside the word instead */
const MAX_BREAK_DISTANCE = 10

export type RankingCardKind = 'podium' | 'rows'

export type RankingCardTree = {
  treeId: string
  /** Seed for the tree ring – same as in the app */
  position: number
  /** null for trees nobody rated */
  rank: number | null
  name: string
  score: string
}

export type RankingCardAward = { title: string; names: string }

export type RankingCard = {
  kind: RankingCardKind
  layout: RankingCardLayout
  /** 1-based */
  page: number
  pageCount: number
  title: string
  date: string
  /** Follow-ups: "Bäume 11–18 von 25"; image 1: null */
  rangeLabel: string | null
  /** Label above the podium; null on follow-ups and without a podium */
  heading: string | null
  /** Empty on follow-ups */
  podium: RankingCardTree[]
  rest: RankingCardTree[]
  /** Special awards as short lines under the podium; only on image 1 and only when there is room */
  awards: RankingCardAward[]
  maxLabel: string
  /** Widest possible score ("20,0", "100") – every ring in an image uses the same size for it */
  maxScore: string
  footer: string
}

type RankingCardMeta = {
  roundName: string
  guestCount: number
  date: Date
}

/**
 * Everything the bundled Latin fonts (assets/fonts) can draw. Keep in sync with the font files.
 * Any other character makes next/og fetch a font from Google Fonts or an emoji from a CDN –
 * sending parts of the names out and failing offline (Raspberry Pi). Never skip cardText().
 */
export const CARD_CHAR =
  /^[\u0020-\u007e\u00a0-\u00ac\u00ae-\u00ff\u0131\u0152\u0153\u02bc\u02c6\u02da\u02dc\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u2032\u2033\u2039\u203a\u2044\u20ac\u2122\u2212]$/

/** Letters without a decomposition into base + accent */
const TRANSLITERATIONS: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ħ: 'h', Ħ: 'H', ŧ: 't', Ŧ: 'T', '\u2010': '-', '\u2011': '-' }

/** Text for the image: "Graševina" → "Grasevina", emoji and other scripts are dropped. */
export function cardText(text: string): string {
  return Array.from(text.normalize('NFC').replace(/\s+/g, ' '), (c) => {
    if (CARD_CHAR.test(c)) return c
    // š → s + caron → s; ﬁ → fi
    const base = (TRANSLITERATIONS[c] ?? c).normalize('NFKD').replace(/\p{M}/gu, '')
    return Array.from(base).filter((b) => CARD_CHAR.test(b)).join('')
  })
    .join('')
    .replace(/ {2,}/g, ' ')
    .trim()
}

const isBreak = (c: string) => c === ' ' || c === '-' || c === '/'

/** Cuts by characters (not UTF-16 units), preferably at a word break, and ends with an ellipsis. */
export function truncate(text: string, max: number): string {
  const chars = Array.from(text.trim())
  if (chars.length <= max) return chars.join('')
  let end = max - 1
  while (end > 0 && !isBreak(chars[end])) end--
  if (end < max - 1 - MAX_BREAK_DISTANCE) end = max - 1
  // No dangling "&", "–" or comma before the ellipsis
  return chars.slice(0, end).join('').replace(/[\s\p{P}\p{S}]+$/u, '') + '…'
}

function layoutFor(rows: number): RankingCardLayout {
  return rows <= 0 ? 'stacked' : rows <= 3 ? 'roomy' : 'compact'
}

/** Rows below the podium for a round with this many trees. */
function rowCount(treeCount: number): number {
  return Math.max(0, treeCount - PODIUM_SIZE)
}

/** Address of one share image – image 1 has no parameter, so a single image keeps its old address. */
export function rankingImageUrl(code: string, page: number): string {
  const base = `/runde/${code}/ergebnis/image`
  return page === 1 ? base : `${base}?bild=${page}`
}

/** How many share images a round with this many trees needs. */
export function rankingImageCount(treeCount: number): number {
  return imageCountFor(rowCount(treeCount), PODIUM_ROWS)
}

function imageCountFor(rows: number, firstCapacity: number): number {
  if (rows <= firstCapacity) return 1
  return 1 + Math.ceil((rows - firstCapacity) / CONTINUATION_ROWS)
}

/** Rows per image: image 1 takes up to `firstCapacity`, the rest is spread evenly, larger images first. */
function splitRows(rows: number, imageCount: number, firstCapacity = PODIUM_ROWS): number[] {
  const first = Math.min(firstCapacity, Math.ceil(rows / imageCount))
  const rest = rows - first
  const others = imageCount - 1
  return [first, ...Array.from({ length: others }, (_, i) => Math.floor(rest / others) + (i < rest % others ? 1 : 0))]
}

/**
 * View model for the shareable result images – all trees, rated ones by rank, then unrated ones by
 * number. Image 1 has the podium, follow-ups only rows.
 */
export function rankingCards(results: Results, scale: Scale, meta: RankingCardMeta): RankingCard[] {
  const list = results.trees
  const podiumEntries = list.slice(0, PODIUM_SIZE)
  // Unrated trees never stand on the podium – they lead the rows (they are all unrated from here on)
  const podiumTrees = podiumEntries.filter((w) => w.rank !== null)
  const rows = [...podiumEntries.filter((w) => w.rank === null), ...list.slice(PODIUM_SIZE)]
  // Image 1 holds SINGLE_IMAGE_TREES entries in total: unrated trees that left the podium take its places
  const firstCapacity = SINGLE_IMAGE_TREES - podiumTrees.length
  const pageCount = imageCountFor(rows.length, firstCapacity)
  const sizes = splitRows(rows.length, pageCount, firstCapacity)
  const layout = layoutFor(sizes[0])

  const toTree = (w: TreeResult, budget: Budget | null): RankingCardTree => {
    const name = truncate(cardText(w.name) || w.label, budget?.name ?? MAX_ROW_NAME)
    return {
      treeId: w.treeId,
      position: w.position,
      rank: w.rank,
      name,
      score: w.score === null ? UNRATED_SCORE : formatScaled(w.score, scale),
    }
  }

  const { max } = SCALES[scale]
  // A score with bonus points can pass the maximum: "von 5" would be wrong
  const withBonus = list.some((w) => (w.bonus ?? 0) > 0)
  const guests = meta.guestCount === 1 ? '1 Gast' : `${meta.guestCount} Gäste`
  const title = truncate(cardText(meta.roundName) || FALLBACK_TITLE, MAX_TITLE)
  const date = formatDate(meta.date)
  const scaleAndGuests = `${SCALE_LABELS[scale]} · ${guests}`

  const nameOf = new Map(list.map((w) => [w.treeId, cardText(w.name) || w.label]))
  const awards = computeAwards(results)
    .slice(0, MAX_CARD_AWARDS[layout])
    .map((a) => ({
      title: cardText(a.title),
      names: truncate(a.treeIds.map((id) => nameOf.get(id)).join(' und '), MAX_AWARD_NAMES),
    }))

  let offset = 0
  return sizes.map((size, i) => {
    const page = i + 1
    const pageRows = rows.slice(offset, offset + size)
    const first = podiumTrees.length + offset
    offset += size
    const isFirst = page === 1
    return {
      kind: isFirst ? 'podium' : 'rows',
      layout: isFirst ? layout : 'compact',
      page,
      pageCount,
      title,
      date,
      rangeLabel: isFirst ? null : `Bäume ${first + 1}–${first + size} von ${list.length}`,
      heading: isFirst && podiumTrees.length > 0 ? PODIUM_HEADING : null,
      podium: isFirst ? podiumTrees.map((w, j) => toTree(w, PODIUM_BUDGET[layout][j === 0 ? 0 : 1])) : [],
      rest: pageRows.map((w) => toTree(w, null)),
      awards: isFirst && podiumTrees.length > 0 ? awards : [],
      maxLabel: withBonus ? 'inkl. Zusatz' : `von ${max}`,
      maxScore: formatScore(max, scale),
      footer: pageCount > 1 ? `Bild ${page} von ${pageCount}${SEPARATOR}${scaleAndGuests}` : scaleAndGuests,
    }
  })
}

const UMLAUTS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd' }

/** "Christbaumloben bei Paul" → "christbaumloben-bei-paul" – ASCII only, safe for any download header; '' when nothing is left. */
export function fileSlug(roundName: string): string {
  return roundName
    // Compose first: a decomposed "ü" (u + ¨) would otherwise lose its "e"
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüßæœøłđ]/g, (c) => UMLAUTS[c])
    // é → e etc.: split off the accents, then drop everything that isn't ASCII
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_SLUG)
    .replace(/^-+|-+$/g, '')
}

/**
 * "Christbaumloben bei Paul" → "christbaumloben-bei-paul-ergebnis.png", with several images "…-ergebnis-2.png"
 * – ASCII only, safe for any download header.
 */
export function rankingImageFilename(roundName: string, page = 1, pageCount = 1): string {
  return `${fileSlug(roundName) || 'christbaumloben'}-ergebnis${pageCount > 1 ? `-${page}` : ''}.png`
}
