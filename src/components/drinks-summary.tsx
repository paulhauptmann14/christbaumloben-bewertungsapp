import { formatScore } from '@/lib/runde/results'
import type { DrinkSummary } from '@/lib/runde/drinks'

const count = (n: number) => n.toLocaleString('de-DE')

/** "3 Bier · 1 Schnaps" – a missing kind is left out */
function line(beer: number | null, schnaps: number | null, format: (n: number) => string): string {
  return [beer === null ? null : `${format(beer)} Bier`, schnaps === null ? null : `${format(schnaps)} Schnaps`]
    .filter((part): part is string => part !== null)
    .join(' · ')
}

/** "Bier: Augustiner Helles · Schnaps: Williams" – a kind without names is left out */
function namesLine(beerNames: string[], schnapsNames: string[]): string {
  return [
    beerNames.length > 0 ? `Bier: ${beerNames.join(', ')}` : null,
    schnapsNames.length > 0 ? `Schnaps: ${schnapsNames.join(', ')}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
}

/**
 * "Zurechnungsfähigkeit": what the group drank, what you drank, and the average per tree.
 * Without guest names – the group figures are sums and averages, the drinks are listed per tree only.
 */
export function DrinksSummary({ summary }: { summary: DrinkSummary }) {
  const { total, mine, trees } = summary
  return (
    <section aria-labelledby="drinks-summary-heading">
      <h2 id="drinks-summary-heading" className="font-display text-2xl font-medium">
        Zurechnungsfähigkeit
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Wie viel und was getrunken wurde – ohne Namen.</p>
      {total && <p className="mt-3 font-medium">Zusammen: {line(total.beer, total.schnaps, count)}</p>}
      {mine && <p className="mt-1 text-muted-foreground">Du: {line(mine.beer, mine.schnaps, count)}</p>}
      {trees.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 border-t border-border">
          {trees.map((tree) => (
            <li key={tree.position} className="border-b border-border py-3 text-sm">
              <span className="font-medium">
                Baum #{tree.position} · {tree.name}
              </span>
              {(tree.beer !== null || tree.schnaps !== null) && (
                <span className="text-muted-foreground">
                  {' '}
                  – im Schnitt {line(tree.beer, tree.schnaps, (n) => formatScore(n))}
                </span>
              )}
              {(tree.beerNames.length > 0 || tree.schnapsNames.length > 0) && (
                <span className="mt-0.5 block break-words text-muted-foreground">
                  {namesLine(tree.beerNames, tree.schnapsNames)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
