import { completePersonScores, type Results, type ResultsInput } from './results'

/** A guest needs this many complete ratings to compete for "Strengster" / "Großzügigster Juror". */
export const MIN_JUROR_RATINGS = 2
/** A tree needs this many complete ratings to have a spread of scores. */
export const MIN_SPREAD_RATINGS = 2
const EPSILON = 1e-9

export type GuestTitleKey = 'strictest' | 'generous' | 'fastest' | 'thirstiest'
export type TreeTitleKey = 'discussed' | 'unanimous' | 'beeriest'

/**
 * A title with guest names (the owner allows names here – only for these titles, never per-guest values).
 * `value`: strictest/generous = the guest's mean (1–5, bonus left out), fastest = finishing time in ms,
 * thirstiest = drinks in total.
 */
export type GuestTitle = { key: GuestTitleKey; title: string; names: string[]; value: number }
/** A title for trees, without any guest. `value`: spread of the scores, or the average beer count. */
export type TreeTitle = { key: TreeTitleKey; title: string; trees: { position: number; name: string }[]; value: number }

export type Stats = {
  guestTitles: GuestTitle[]
  treeTitles: TreeTitle[]
  /** Complete ratings the charts are based on */
  ratingCount: number
  /** All main-criterion stars of the complete ratings, 1–5 */
  starDistribution: { stars: number; count: number }[]
  /** Mean per main criterion over all complete ratings, in criterion order; null without ratings */
  criterionAverages: { id: string; name: string; average: number | null }[]
  /** Lowest, highest and mean score of the guests per rated tree, by place (scores like the ranking, incl. bonus) */
  treeRanges: { position: number; name: string; rank: number; min: number; max: number; mean: number }[]
  /** The group's drinks over the evening (sum of each guest's highest count so far); null without counts */
  drinksTimeline: { time: number; beer: number; schnaps: number }[] | null
}

export const GUEST_TITLES: Record<GuestTitleKey, string> = {
  strictest: 'Strengster Juror',
  generous: 'Großzügigster Juror',
  fastest: 'Am schnellsten fertig',
  thirstiest: 'Durstigster Gast',
}
export const TREE_TITLES: Record<TreeTitleKey, string> = {
  discussed: 'Am meisten diskutiert',
  unanimous: 'Einigster Baum',
  beeriest: 'Bierigster Baum',
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const time = (iso: string | undefined) => (iso ? Date.parse(iso) : NaN)
const byName = (a: string, b: string) => a.localeCompare(b, 'de')

/** Entries whose value is the extreme (ties within EPSILON included). */
function extremes<T extends { value: number }>(entries: T[], pick: 'min' | 'max'): T[] {
  if (entries.length === 0) return []
  const values = entries.map((e) => e.value)
  const best = pick === 'min' ? Math.min(...values) : Math.max(...values)
  return entries.filter((e) => Math.abs(e.value - best) < EPSILON)
}

/**
 * Statistics for the end of a round: titles for guests (with names) and trees, and the data of the charts.
 * Pure; `names` maps participant IDs to names – a guest without a name (removed meanwhile) gets no title.
 */
export function computeStats(input: ResultsInput, results: Results, names: Record<string, string>): Stats {
  const criteria = [...input.criteria].sort((a, b) => a.position - b.position)
  const main = criteria.filter((c) => !c.bonus)
  const complete = completePersonScores({ criteria, ratings: input.ratings })
  const known = (id: string) => Object.hasOwn(names, id)

  const guestTitle = (key: GuestTitleKey, winners: { id: string; value: number }[]): GuestTitle[] =>
    winners.length === 0
      ? []
      : [{ key, title: GUEST_TITLES[key], names: winners.map((w) => names[w.id]).sort(byName), value: winners[0].value }]

  // Jurors: weighted mean of the main criteria (bonus left out), guests with enough complete ratings
  const guestIds = [...new Set(complete.map((c) => c.participantId))].filter(known)
  const jurors = guestIds.flatMap((id) => {
    const own = complete.filter((c) => c.participantId === id)
    return own.length >= MIN_JUROR_RATINGS ? [{ id, value: mean(own.map((c) => c.base)) }] : []
  })
  const jurorsDiffer =
    jurors.length >= 2 && Math.max(...jurors.map((j) => j.value)) - Math.min(...jurors.map((j) => j.value)) > EPSILON
  const juror = jurorsDiffer
    ? [...guestTitle('strictest', extremes(jurors, 'min')), ...guestTitle('generous', extremes(jurors, 'max'))]
    : []

  // Fastest: complete ratings for every tree; finished when the last of them was first saved
  const treeIds = new Set(input.trees.map((t) => t.id))
  const createdOf = new Map(
    input.ratings.map((r) => [`${r.participantId}:${r.treeId}`, time(r.createdAt)] as const),
  )
  const finishers =
    treeIds.size === 0
      ? []
      : guestIds.flatMap((id) => {
          const done = complete.filter((c) => c.participantId === id && treeIds.has(c.treeId))
          if (new Set(done.map((c) => c.treeId)).size < treeIds.size) return []
          const finished = Math.max(...done.map((c) => createdOf.get(`${id}:${c.treeId}`) ?? NaN))
          return Number.isFinite(finished) ? [{ id, value: finished }] : []
        })

  // Thirstiest: each guest's highest beer + highest schnaps count (they are cumulative)
  const peak = (id: string, kind: 'beer' | 'schnaps') =>
    Math.max(0, ...input.ratings.filter((r) => r.participantId === id && typeof r[kind] === 'number').map((r) => r[kind]!))
  const drinkers = [...new Set(input.ratings.filter((r) => typeof r.beer === 'number' || typeof r.schnaps === 'number').map((r) => r.participantId))]
    .filter(known)
    .map((id) => ({ id, value: peak(id, 'beer') + peak(id, 'schnaps') }))
  const thirstiest = extremes(drinkers, 'max').filter((d) => d.value > 0)

  // Spread of the guests' scores per tree
  const treeName = new Map(input.trees.map((t) => [t.id, { position: t.position, name: t.name }]))
  const treeTitle = (key: TreeTitleKey, winners: { id: string; value: number }[]): TreeTitle[] =>
    winners.length === 0
      ? []
      : [
          {
            key,
            title: TREE_TITLES[key],
            trees: winners.map((w) => treeName.get(w.id)!).sort((a, b) => a.position - b.position),
            value: winners[0].value,
          },
        ]
  const spreads = input.trees.flatMap((t) => {
    const scores = complete.filter((c) => c.treeId === t.id).map((c) => c.score)
    return scores.length >= MIN_SPREAD_RATINGS ? [{ id: t.id, value: Math.max(...scores) - Math.min(...scores) }] : []
  })
  const spreadsDiffer =
    spreads.length >= 2 && Math.max(...spreads.map((s) => s.value)) - Math.min(...spreads.map((s) => s.value)) > EPSILON
  const spread = spreadsDiffer
    ? [...treeTitle('discussed', extremes(spreads, 'max')), ...treeTitle('unanimous', extremes(spreads, 'min'))]
    : []

  // Beeriest: average beer drunk AT the tree. The counts are cumulative ("so far"), so each rating's count minus
  // the guest's highest count from their earlier ratings – otherwise the last trees of the evening always win.
  const drunkHere = new Map<(typeof input.ratings)[number], number>()
  for (const id of new Set(input.ratings.map((r) => r.participantId))) {
    const own = input.ratings
      .filter((r) => r.participantId === id && typeof r.beer === 'number')
      .sort((a, b) => time(a.createdAt) - time(b.createdAt))
    let before = 0
    for (const r of own) {
      drunkHere.set(r, Math.max(0, r.beer! - before))
      before = Math.max(before, r.beer!)
    }
  }
  const beers = input.trees.flatMap((t) => {
    const counts = input.ratings.filter((r) => r.treeId === t.id && drunkHere.has(r)).map((r) => drunkHere.get(r)!)
    return counts.length > 0 ? [{ id: t.id, value: mean(counts) }] : []
  })
  const beeriest = extremes(beers, 'max').filter((b) => b.value > 0)

  // Charts
  const starDistribution = [1, 2, 3, 4, 5].map((stars) => ({
    stars,
    count: complete.reduce((n, c) => n + main.filter((m) => c.values[m.id] === stars).length, 0),
  }))
  const criterionAverages = main.map((c) => ({
    id: c.id,
    name: c.name,
    average: complete.length > 0 ? mean(complete.map((r) => r.values[c.id])) : null,
  }))
  const treeRanges = results.trees.flatMap((t) => {
    const scores = complete.filter((c) => c.treeId === t.treeId).map((c) => c.score)
    if (t.rank === null || t.score === null || scores.length === 0) return []
    return [{ position: t.position, name: t.name, rank: t.rank, min: Math.min(...scores), max: Math.max(...scores), mean: t.score }]
  })

  return {
    guestTitles: [...juror, ...guestTitle('fastest', extremes(finishers, 'min')), ...guestTitle('thirstiest', thirstiest)],
    treeTitles: [...spread, ...treeTitle('beeriest', beeriest)],
    ratingCount: complete.length,
    starDistribution,
    criterionAverages,
    treeRanges,
    drinksTimeline: drinksTimeline(input.ratings),
  }
}

/** Sum of each guest's highest beer / schnaps count so far, at every save that carries a count. */
function drinksTimeline(ratings: ResultsInput['ratings']): Stats['drinksTimeline'] {
  const events = ratings
    .filter((r) => (typeof r.beer === 'number' || typeof r.schnaps === 'number') && Number.isFinite(time(r.updatedAt)))
    .sort((a, b) => time(a.updatedAt) - time(b.updatedAt))
  if (events.length === 0) return null
  const starts = ratings.map((r) => time(r.createdAt)).filter(Number.isFinite)
  const start = Math.min(time(events[0].updatedAt), ...starts)

  const peaks = new Map<string, { beer: number; schnaps: number }>()
  const timeline = [{ time: start, beer: 0, schnaps: 0 }]
  for (const r of events) {
    const prev = peaks.get(r.participantId) ?? { beer: 0, schnaps: 0 }
    peaks.set(r.participantId, { beer: Math.max(prev.beer, r.beer ?? 0), schnaps: Math.max(prev.schnaps, r.schnaps ?? 0) })
    let beer = 0
    let schnaps = 0
    for (const p of peaks.values()) {
      beer += p.beer
      schnaps += p.schnaps
    }
    timeline.push({ time: time(r.updatedAt), beer, schnaps })
  }
  return timeline
}
