import { computeAwards } from './awards'
import type { Results } from './results'

/** Places that get a certificate, whatever else the tree won */
const PLACES = 3

export type Certificate = {
  treeId: string
  position: number
  name: string
  /** "1. Platz", or the special award of a tree off the podium */
  headline: string
  /** Further special awards of the same tree */
  awards: string[]
  score: number | null
  /** On the podium: the certificate shows the score */
  rank: number | null
}

/** One certificate per tree that won something: the first three places (ties included), then the special awards. */
export function computeCertificates(results: Results): Certificate[] {
  const awards = computeAwards(results)
  return results.trees.flatMap((tree): Certificate[] => {
    const own = awards.filter((a) => a.treeIds.includes(tree.treeId)).map((a) => a.title)
    const place = tree.rank !== null && tree.rank <= PLACES ? tree.rank : null
    const headlines = place === null ? own : [`${place}. Platz`, ...own]
    if (headlines.length === 0) return []
    const [headline, ...rest] = headlines
    return [{ treeId: tree.treeId, position: tree.position, name: tree.name, headline, awards: rest, score: tree.score, rank: place }]
  })
}
