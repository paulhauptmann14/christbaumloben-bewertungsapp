import type { ReactNode } from 'react'
import { StatsChart } from '@/components/stats-chart-lazy'
import type { StatsChartProps } from '@/components/stats-charts'
import type { Stats } from '@/lib/runde/stats'
import { chartSummaries, titleDetail } from '@/lib/runde/stats-text'

const join = (parts: string[]) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)}`)

function Title({ title, who, detail }: { title: string; who: string; detail: string }) {
  return (
    <li className="min-w-0 border-b border-border py-3">
      <p className="text-sm font-medium text-gold-ink">{title}</p>
      <p className="font-display text-lg font-medium leading-tight break-words text-pretty">{who}</p>
      <p className="text-sm tabular-nums text-muted-foreground">{detail}</p>
    </li>
  )
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={className} />
      {label}
    </span>
  )
}

/** One chart: visible heading, the chart as an image with its text summary, a fixed height while it loads. */
function Figure({
  title,
  summary,
  height,
  chart,
  legend,
}: {
  title: string
  summary: string
  height: number
  chart: StatsChartProps
  /** Key to the colours, hidden from screen readers (the summary says it all) */
  legend?: ReactNode
}) {
  return (
    <figure className="min-w-0">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      {legend && (
        <p aria-hidden className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          {legend}
        </p>
      )}
      <div role="img" aria-label={summary} className="mt-3" style={{ minHeight: height }}>
        <StatsChart {...chart} />
      </div>
    </figure>
  )
}

/**
 * "Zahlen & Diagramme" at the end of a round: titles for guests (with names – the only place in the results
 * that names guests, announced on joining and in the privacy policy) and for trees, plus four charts.
 */
export function ResultsStats({ stats }: { stats: Stats }) {
  if (stats.ratingCount === 0) return null
  const summaries = chartSummaries(stats)
  const titles = [
    ...stats.guestTitles.map((t) => ({ key: t.key, title: t.title, who: join(t.names), detail: titleDetail(t) })),
    ...stats.treeTitles.map((t) => ({
      key: t.key,
      title: t.title,
      who: join(t.trees.map((tree) => `#${tree.position} ${tree.name}`)),
      detail: titleDetail(t),
    })),
  ]
  return (
    <section aria-labelledby="stats-heading">
      <h2 id="stats-heading" className="font-display text-2xl font-medium">
        Zahlen & Diagramme
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Wer wie bewertet hat – hier mit Namen.</p>
      {titles.length > 0 && (
        <ul aria-label="Titel des Abends" className="mt-3 grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-8">
          {titles.map((t) => (
            <Title key={t.key} title={t.title} who={t.who} detail={t.detail} />
          ))}
        </ul>
      )}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-12">
        <Figure title="Alle Sterne" summary={summaries.stars} height={208} chart={{ kind: 'stars', data: stats.starDistribution }} />
        <Figure
          title="Ø je Kriterium"
          summary={summaries.criteria}
          height={stats.criterionAverages.length * 52 + 8}
          chart={{ kind: 'criteria', data: stats.criterionAverages }}
        />
        {stats.treeRanges.length > 0 && (
          <Figure
            title="Von–bis je Baum, nach Platz"
            summary={summaries.ranges}
            height={240}
            chart={{ kind: 'ranges', data: stats.treeRanges }}
            legend={
              <>
                <Swatch className="h-2.5 w-1.5 rounded-full bg-fir/35" label="niedrigste bis höchste Note" />
                <Swatch className="size-2 rounded-full bg-gold-ink" label="Note des Baums" />
              </>
            }
          />
        )}
        {stats.drinksTimeline && summaries.drinks && (
          <Figure
            title="Getränke im Lauf des Abends"
            summary={summaries.drinks}
            height={208}
            chart={{ kind: 'drinks', data: stats.drinksTimeline }}
            legend={
              <>
                <Swatch className="size-2.5 rounded-sm bg-gold/50" label="Bier" />
                <Swatch className="size-2.5 rounded-sm bg-fir/35" label="Schnaps" />
              </>
            }
          />
        )}
      </div>
    </section>
  )
}
