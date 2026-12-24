import { DrinksSummary } from '@/components/drinks-summary'
import { PhotoStrip } from '@/components/photo-strip'
import { PhotoThumb } from '@/components/photo-thumb'
import { TreeRing } from '@/components/tree-ring'
import { ResultsReview } from '@/components/results-review'
import { ResultsStats } from '@/components/results-stats'
import { ShareTreeCard } from '@/components/share-tree-card'
import { ScoringExplainer } from '@/components/scoring-explainer'
import { computeAwards } from '@/lib/runde/awards'
import type { StripPhoto } from '@/lib/photo/gallery'
import type { DrinkSummary } from '@/lib/runde/drinks'
import type { RoundStatus } from '@/lib/runde/rules'
import { SCALES, type Scale } from '@/lib/runde/presets'
import { formatScaled, formatScore, type Results, type TreeResult } from '@/lib/runde/results'
import type { Review } from '@/lib/runde/review'
import type { Stats } from '@/lib/runde/stats'
import { cn } from '@/lib/utils'

/** "Platz 2", and "Platz 2 · gleichauf" when another tree shares the rank */
function placeLabel(rank: number | null, tied: Set<number>): string {
  return `Platz ${rank}${rank !== null && tied.has(rank) ? ' · gleichauf' : ''}`
}

/** "4,3 + 0,6 Zusatz" – only for rounds with bonus criteria and a tree that earned some */
function bonusBreakdown(results: Results, tree: TreeResult): string | null {
  if (!results.hasBonus || tree.baseScore === null || tree.bonus === null || tree.bonus <= 0) return null
  return `${formatScore(tree.baseScore)} + ${formatScore(tree.bonus)} Zusatz`
}

function TreeIdentity({
  tree,
  revealed,
  delayMs,
  size = 'md',
  breakdown,
}: {
  tree: TreeResult
  revealed: boolean
  delayMs: number
  size?: 'lg' | 'md'
  breakdown: string | null
}) {
  const nameClass = cn('font-display font-medium leading-tight tracking-tight', size === 'lg' ? 'text-2xl' : 'text-lg')
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{tree.label}</p>
      <p
        key={revealed ? 'revealed' : 'open'}
        className={cn(nameClass, revealed && 'reveal-up')}
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {tree.name}
      </p>
      {tree.description && <p className="text-sm text-pretty break-words text-muted-foreground">{tree.description}</p>}
      {breakdown && <p className="mt-1 text-sm tabular-nums text-muted-foreground">{breakdown}</p>}
      <p className="mt-1 text-xs text-muted-foreground">
        {tree.ratingCount} {tree.ratingCount === 1 ? 'Bewertung' : 'Bewertungen'}
      </p>
    </div>
  )
}

/** Score inside the tree ring; the ring itself is decorative, hence separate text for screen readers. */
function ScoreRing({
  tree,
  size,
  revealed,
  delayMs,
  scale,
  withBonus,
}: {
  tree: TreeResult
  size: number
  revealed: boolean
  delayMs: number
  scale: Scale
  /** The score includes bonus points: it can pass the maximum, so "von 5" would be wrong */
  withBonus: boolean
}) {
  const score = formatScaled(tree.score, scale)
  const max = SCALES[scale].max
  return (
    <div className="relative shrink-0">
      <TreeRing seed={tree.position} size={size} animation={revealed ? 'soak' : undefined} delayMs={delayMs}>
        <span className="flex flex-col items-center">
          <span className={cn('font-display font-medium', size > 120 ? 'text-5xl' : 'text-3xl')}>
            {score}
          </span>
          <span className="text-[11px] text-muted-foreground">{withBonus ? 'inkl. Zusatz' : `von ${max}`}</span>
        </span>
      </TreeRing>
      <span className="sr-only">
        Note {score} {withBonus ? 'inklusive Zusatzpunkten' : `von ${max}`}
      </span>
    </div>
  )
}

/** Guests' praise without names, per tree in the order of the evening. */
function TreePraise({ trees, praise }: { trees: TreeResult[]; praise: Record<string, string[]> }) {
  const texts = (w: TreeResult) => (praise[w.treeId] ?? []).filter((note) => note.trim() !== '')
  const withPraise = trees.filter((w) => texts(w).length > 0)
  if (withPraise.length === 0) return null
  return (
    <section aria-labelledby="praise-heading">
      <h2 id="praise-heading" className="font-display text-2xl font-medium">
        Lob
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Ohne Namen, wie geschrieben.</p>
      <ul className="mt-3 grid grid-cols-1 border-t border-border">
        {withPraise.map((tree) => (
          <li key={tree.treeId} className="flex gap-4 border-b border-border py-4">
            <TreeRing seed={tree.position} size={44}>
              <span className="font-display text-sm font-medium">{tree.position}</span>
            </TreeRing>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-medium leading-tight">{tree.name}</p>
              <ul className="mt-2 grid grid-cols-1 gap-2">
                {texts(tree).map((note, i) => (
                  <li key={i} className="whitespace-pre-line break-words text-pretty text-muted-foreground">
                    „{note}“
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Special awards per criterion; only shown once the round is finished. */
function SpecialAwards({ results }: { results: Results }) {
  const awards = computeAwards(results)
  if (awards.length === 0) return null
  const nameOf = new Map(results.trees.map((t) => [t.treeId, t.name]))
  return (
    <section aria-labelledby="awards-heading">
      <h2 id="awards-heading" className="font-display text-2xl font-medium">
        Sonderpreise
      </h2>
      <ul className="mt-3 grid grid-cols-1 border-t border-border">
        {awards.map((award) => (
          <li key={award.criterionId} className="flex items-baseline justify-between gap-4 border-b border-border py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gold-ink">{award.title}</p>
              <p className="font-display text-lg font-medium leading-tight break-words text-pretty">
                {award.treeIds.map((id) => nameOf.get(id)).join(' und ')}
              </p>
            </div>
            <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
              <span className="sr-only">Durchschnitt </span>Ø {formatScore(award.average)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ResultsView({
  results,
  status,
  scale,
  praise,
  review,
  photos,
  thumbs,
  drinks,
  stats,
  treeCardCode,
}: {
  results: Results
  status: RoundStatus
  scale: Scale
  praise?: Record<string, string[]>
  review?: Review | null
  /** Photos by tree ID, oldest (title photo) first: wide on the podium, small in the rows after it */
  photos?: Record<string, readonly StripPhoto[]>
  /** Small version of the title photo by tree ID, for the rows after the podium */
  thumbs?: Record<string, string>
  /** Drink statistics; only shown once the round is finished */
  drinks?: DrinkSummary | null
  /** "Zahlen & Diagramme" (with guest names); only passed on the finished results page */
  stats?: Stats | null
  /** Round code for the "Steckbrief teilen" buttons; only passed once the round is finished */
  treeCardCode?: string
}) {
  const revealed = status === 'finished'
  const ranked = results.trees.filter((w) => w.rank !== null)

  if (ranked.length === 0) {
    return (
      <p className="mt-10 text-muted-foreground">
        Noch keine Bewertungen. Sobald die ersten Sterne vergeben sind, erscheint hier das Ranking.
      </p>
    )
  }

  const [winner, ...runnersUp] = ranked.slice(0, 3)
  const rest = results.trees.slice(1 + runnersUp.length)
  // Ranks that more than one tree holds ("Platz 2 · gleichauf")
  const tied = new Set<number>()
  const seen = new Set<number>()
  for (const w of ranked) {
    if (seen.has(w.rank!)) tied.add(w.rank!)
    seen.add(w.rank!)
  }
  // A tree whose score includes bonus points
  const hasExtra = (tree: TreeResult) => bonusBreakdown(results, tree) !== null
  const byPosition = [...results.trees].sort((a, b) => a.position - b.position)
  const shareCard = (tree: TreeResult) =>
    revealed && treeCardCode ? <ShareTreeCard code={treeCardCode} position={tree.position} treeName={tree.name} /> : null

  return (
    <div className="mt-10 grid grid-cols-1 gap-12">
      <section aria-labelledby="podium-heading">
        <h2 id="podium-heading" className="font-display text-2xl font-medium">
          Schönster Baum
        </h2>
        <ol aria-label="Podest" className="mt-6 grid grid-cols-1 gap-10">
          {/* First place large, with the name beside it – the others deliberately smaller */}
          <li className="grid grid-cols-1 gap-4">
            <div className="flex items-center gap-5">
              <ScoreRing tree={winner} size={152} revealed={revealed} delayMs={500} scale={scale} withBonus={hasExtra(winner)} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-gold-ink">{placeLabel(winner.rank, tied)}</p>
                <TreeIdentity tree={winner} revealed={revealed} delayMs={900} size="lg" breakdown={bonusBreakdown(results, winner)} />
                {shareCard(winner)}
              </div>
            </div>
            <PhotoStrip photos={photos?.[winner.treeId] ?? []} treeName={winner.name} className="sm:max-w-md" />
          </li>
          {runnersUp.length > 0 && (
            <li className="grid grid-cols-2 gap-6 sm:max-w-md md:max-w-none">
              {runnersUp.map((tree, i) => (
                <div key={tree.treeId}>
                  <p className="text-sm font-medium text-gold-ink">{placeLabel(tree.rank, tied)}</p>
                  <div className="-ml-1 mt-1">
                    <ScoreRing tree={tree} size={92} revealed={revealed} delayMs={250 - i * 250} scale={scale} withBonus={hasExtra(tree)} />
                  </div>
                  <div className="mt-2">
                    <TreeIdentity tree={tree} revealed={revealed} delayMs={650 - i * 250} breakdown={bonusBreakdown(results, tree)} />
                    {shareCard(tree)}
                  </div>
                  <PhotoStrip photos={photos?.[tree.treeId] ?? []} treeName={tree.name} className="mt-3" />
                </div>
              ))}
            </li>
          )}
        </ol>
      </section>

      {rest.length > 0 && (
        <ol aria-label="Weitere Plätze" className="grid grid-cols-1 border-t border-border">
          {rest.map((tree, i) => (
            <li key={tree.treeId} className="flex items-center gap-4 border-b border-border py-2">
              {/* The place as "3." in the accent colour – not to be mistaken for the tree number in the ring */}
              <span className="w-12 shrink-0 text-sm font-medium tabular-nums text-gold-ink">
                {tree.rank === null ? (
                  <span className="text-muted-foreground">–</span>
                ) : (
                  <>
                    <span className="sr-only">Platz </span>
                    {tree.rank}.
                    {tied.has(tree.rank) && <span className="block text-[11px] leading-tight font-normal text-muted-foreground">gleichauf</span>}
                  </>
                )}
              </span>
              {photos?.[tree.treeId]?.length ? (
                <PhotoThumb photos={photos[tree.treeId]} thumbUrl={thumbs?.[tree.treeId]} treeName={tree.name} />
              ) : (
                // As wide as a photo, so the names line up
                <div className="flex w-16 shrink-0 justify-center">
                  <TreeRing seed={tree.position} state={tree.score === null ? 'open' : 'done'} size={44}>
                    <span className="font-display text-sm font-medium">{tree.position}</span>
                  </TreeRing>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <TreeIdentity tree={tree} revealed={revealed} delayMs={1100 + i * 80} breakdown={bonusBreakdown(results, tree)} />
                {shareCard(tree)}
              </div>
              <span className="font-display text-xl font-medium">{formatScaled(tree.score, scale)}</span>
            </li>
          ))}
        </ol>
      )}

      {revealed && <SpecialAwards results={results} />}

      {review && <ResultsReview review={review} scale={scale} />}

      {revealed && drinks && <DrinksSummary summary={drinks} />}

      {revealed && stats && <ResultsStats stats={stats} />}

      {praise && <TreePraise trees={byPosition} praise={praise} />}

      <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
          <caption className="mb-3 text-left text-sm font-medium text-muted-foreground">
            Sterne je Kriterium (Ø), Spalten = Baumnummer
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 bg-background py-2 pr-6 text-left font-normal text-muted-foreground">
                Kriterium
              </th>
              {byPosition.map((w) => (
                <th key={w.treeId} scope="col" className="px-3 py-2 text-right font-medium tabular-nums">
                  #{w.position}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.criteria.map((c) => (
              <tr key={c.id}>
                <th
                  scope="row"
                  className="sticky left-0 border-t border-border bg-background py-2 pr-6 text-left font-normal"
                >
                  {c.name}
                  {c.bonus && <span className="ml-2 text-xs text-muted-foreground">Zusatz</span>}
                </th>
                {byPosition.map((w) => (
                  <td key={w.treeId} className="border-t border-border px-3 py-2 text-right">
                    {formatScore(w.criterionAverages[c.id] ?? null)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th
                scope="row"
                className="sticky left-0 border-t border-border bg-background py-2 pr-6 text-left font-semibold"
              >
                {results.hasBonus ? 'Note (inkl. Zusatz)' : `Note (von ${SCALES[scale].max})`}
              </th>
              {byPosition.map((w) => (
                <td
                  key={w.treeId}
                  className="border-t border-border px-3 py-2 text-right font-semibold text-fir"
                >
                  {formatScaled(w.score, scale)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <details className="group max-w-xl">
        <summary className="inline-flex h-12 cursor-pointer list-none items-center gap-2 text-sm font-medium outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
          So wird gerechnet
          <span aria-hidden className="text-muted-foreground transition-transform duration-200 group-open:rotate-90">
            ›
          </span>
        </summary>
        <ScoringExplainer scale={scale} criteria={results.criteria} className="mt-1" />
      </details>
    </div>
  )
}
