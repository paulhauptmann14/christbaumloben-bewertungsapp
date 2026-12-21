import type { Metadata } from 'next'
import { PrintButton } from '@/components/admin/print-button'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { formatDate } from '@/lib/format-date'
import { computeAwards } from '@/lib/runde/awards'
import { computeDrinks } from '@/lib/runde/drinks'
import { formatScore } from '@/lib/runde/results'
import { STATUS_LABELS } from '@/lib/runde/rules'
import { computeStats } from '@/lib/runde/stats'
import { chartSummaries, titleDetail } from '@/lib/runde/stats-text'
import { listParticipantNames } from '@/server/participants'
import { listTreePraise, loadResultsWithInput } from '@/server/results-data'

export const metadata: Metadata = { title: 'Druckansicht · Verwaltung' }

const cell = 'border-b border-border px-2 py-1.5 text-left align-top'
const num = 'border-b border-border px-2 py-1.5 text-right align-top tabular-nums'

/**
 * Print-friendly results for the organizer: the full ranking table, special awards and – once the round is
 * finished – the statistics as text. Checks admin access itself (the layout alone doesn't protect).
 */
export default async function AdminResultsPrintPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const finished = round.status === 'finished'
  const sb = getSupabase()
  const [{ input, results }, names, praise] = await Promise.all([
    loadResultsWithInput(sb, round.id),
    // Statistics (with the title holders' names) only once finished, like on the results page
    finished ? listParticipantNames(sb, round.id) : undefined,
    finished ? listTreePraise(sb, round.id) : undefined,
  ])
  const main = results.criteria.filter((c) => !c.bonus)
  const awards = computeAwards(results)
  const drinks = computeDrinks(input, null)
  const drinksOf = new Map((drinks?.trees ?? []).map((t) => [t.position, t]))
  const stats = names ? computeStats(input, results, names) : null
  const praised = [...results.trees]
    .sort((a, b) => a.position - b.position)
    .flatMap((t) => (praise?.[t.treeId]?.length ? [{ ...t, praise: praise[t.treeId] }] : []))
  const nameOf = new Map(results.trees.map((t) => [t.treeId, `#${t.position} ${t.name}`]))

  return (
    <article className="grid grid-cols-1 gap-8 print:gap-6 print:text-[11pt]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-3xl leading-tight break-words">{round.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Ergebnis · {formatDate(round.createdAt)} · {STATUS_LABELS[round.status]}
            {!finished && ' – Zwischenstand'}
          </p>
        </div>
        <PrintButton />
      </header>

      <section aria-labelledby="print-ranking">
        <h3 id="print-ranking" className="font-display text-xl font-medium">
          Rangliste
        </h3>
        {/* Scrolls sideways on phones; on paper it takes the page width */}
        <div className="-mx-4 mt-2 overflow-x-auto px-4 print:mx-0 print:overflow-visible print:px-0">
          <table className="w-full min-w-max border-collapse text-sm print:min-w-0 print:text-[9pt]">
            <thead>
              <tr>
                <th scope="col" className={num}>Platz</th>
                <th scope="col" className={num}>#</th>
                <th scope="col" className={cell}>Baumbesitzer</th>
                <th scope="col" className={num}>Note</th>
                {results.hasBonus && <th scope="col" className={num}>Zusatz</th>}
                <th scope="col" className={num}>Bewertungen</th>
                {main.map((c) => (
                  <th key={c.id} scope="col" className={num}>
                    Ø {c.name}
                  </th>
                ))}
                {drinks && <th scope="col" className={num}>Ø Bier</th>}
                {drinks && <th scope="col" className={num}>Ø Schnaps</th>}
              </tr>
            </thead>
            <tbody>
              {results.trees.map((t) => {
                const drink = drinksOf.get(t.position)
                return (
                  <tr key={t.treeId}>
                    <td className={num}>{t.rank ?? '–'}</td>
                    <td className={num}>{t.position}</td>
                    <th scope="row" className={`${cell} font-medium`}>
                      {t.name}
                    </th>
                    <td className={`${num} font-semibold`}>{formatScore(t.score)}</td>
                    {results.hasBonus && <td className={num}>{formatScore(t.bonus)}</td>}
                    <td className={num}>{t.ratingCount}</td>
                    {main.map((c) => (
                      <td key={c.id} className={num}>
                        {formatScore(t.criterionAverages[c.id] ?? null)}
                      </td>
                    ))}
                    {drinks && <td className={num}>{formatScore(drink?.beer ?? null)}</td>}
                    {drinks && <td className={num}>{formatScore(drink?.schnaps ?? null)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {awards.length > 0 && (
        <section aria-labelledby="print-awards" className="break-inside-avoid">
          <h3 id="print-awards" className="font-display text-xl font-medium">
            Sonderpreise
          </h3>
          <ul className="mt-2 grid grid-cols-1 gap-1 text-sm">
            {awards.map((a) => (
              <li key={a.criterionId}>
                <span className="font-medium">{a.title}:</span> {a.treeIds.map((id) => nameOf.get(id)).join(' und ')} (Ø{' '}
                {formatScore(a.average)})
              </li>
            ))}
          </ul>
        </section>
      )}

      {praised.length > 0 && (
        <section aria-labelledby="print-praise">
          <h3 id="print-praise" className="font-display text-xl font-medium">
            Lob
          </h3>
          <ul className="mt-2 grid grid-cols-1 gap-3 text-sm">
            {praised.map((t) => (
              <li key={t.treeId} className="break-inside-avoid">
                <p className="font-medium">
                  #{t.position} {t.name}
                </p>
                <ul>
                  {t.praise.map((line, i) => (
                    <li key={i} className="whitespace-pre-line break-words">
                      „{line}“
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stats && stats.ratingCount > 0 && (
        <section aria-labelledby="print-stats" className="break-inside-avoid">
          <h3 id="print-stats" className="font-display text-xl font-medium">
            Zahlen
          </h3>
          {stats.guestTitles.length + stats.treeTitles.length > 0 && (
            <ul className="mt-2 grid grid-cols-1 gap-1 text-sm">
              {stats.guestTitles.map((t) => (
                <li key={t.key}>
                  <span className="font-medium">{t.title}:</span> {t.names.join(', ')} ({titleDetail(t)})
                </li>
              ))}
              {stats.treeTitles.map((t) => (
                <li key={t.key}>
                  <span className="font-medium">{t.title}:</span> {t.trees.map((tree) => `#${tree.position} ${tree.name}`).join(', ')} (
                  {titleDetail(t)})
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-3 grid grid-cols-1 gap-1 text-sm text-muted-foreground">
            {Object.values(chartSummaries(stats))
              .filter((line): line is string => line !== null)
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ul>
        </section>
      )}
    </article>
  )
}
