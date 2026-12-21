import type { Metadata } from 'next'
import Link from 'next/link'
import { Download } from 'lucide-react'
import { AdminLink } from '@/components/admin-link'
import { RoundCode } from '@/components/round-code'
import { AutoRefresh, RefreshOnReturn } from '@/components/auto-refresh'
import { BottomBar } from '@/components/bottom-bar'
import { PageShell } from '@/components/page-shell'
import { PendingRatingsSync } from '@/components/pending-ratings-sync'
import { RoundDescription } from '@/components/round-description'
import { RoundLogo } from '@/components/round-logo'
import { ResultImageLinks } from '@/components/result-image-links'
import { ResultsSection } from '@/components/results-section'
import { ShareResultsImage } from '@/components/share-results-image'
import { StatusPill } from '@/components/status-pill'
import { backLink, marginNote, textLink, textLinkFocus } from '@/components/styles'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { requireRound } from '@/lib/data'
import { canSeeLiveResults, LIVE_RESULTS_HIDDEN_HINT } from '@/lib/runde/rules'
import { rankingImageCount } from '@/lib/runde/ranking-card'
import { getSupabase } from '@/db/supabase'
import { roundLogoUrl } from '@/server/logo'
import { countTrees } from '@/server/trees'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Ergebnisse' }

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ ended?: string }> }

export default async function ResultsPage({ params, searchParams }: Props) {
  const { code } = await params
  const { ended } = await searchParams
  const round = await requireRound(code, '/ergebnis')

  const [admin, participant, treeCount, logoUrl] = await Promise.all([
    isAdmin(round),
    getCurrentParticipant(round),
    round.status === 'finished' ? countTrees(getSupabase(), round.id) : 0,
    roundLogoUrl(getSupabase(), round),
  ])
  const imageCount = rankingImageCount(treeCount)

  return (
    <PageShell width="wide">
      {round.status === 'finished' ? <RefreshOnReturn /> : <AutoRefresh />}
      {/* Wraps on narrow phones instead of squeezing the back link into a column */}
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        {participant && round.status === 'active' ? (
          <Link href={`/runde/${round.code}`} className={cn(backLink, 'whitespace-nowrap')}>
            ‹ Alle Bäume
          </Link>
        ) : (
          <span />
        )}
        <div className="ml-auto flex items-center gap-4">
          <RoundCode code={round.code} />
          <AdminLink code={round.code} />
          <StatusPill status={round.status} />
        </div>
      </div>
      <RoundLogo url={logoUrl} alt="" size="sm" className="mt-4" />
      <h1 className="mt-4 font-display text-4xl md:text-5xl leading-tight lg:text-5xl">{round.name}</h1>
      <RoundDescription text={round.description} className="mt-3" />
      {/* A guest who was in the middle of rating lands here via ?ended=1 */}
      {ended === '1' && round.status === 'finished' && (
        <p role="status" className={cn(marginNote, 'mt-4')}>
          Die Runde ist beendet – hier ist das Ergebnis.
        </p>
      )}
      {/* A guest's ratings kept without network: sent while the round runs, else they learn why not */}
      {participant && <PendingRatingsSync code={round.code} />}
      {/* Sharing the final ranking is the main action once finished: fixed bar on phones, below the title from lg */}
      {round.status === 'finished' && (
        <>
          <BottomBar>
            <ShareResultsImage code={round.code} title={round.name} imageCount={imageCount} />
          </BottomBar>
          {/* Several images: their links stay out of the bar – below the title on phones, under the button from lg */}
          <ResultImageLinks code={round.code} imageCount={imageCount} className="mt-4 lg:mt-2" />
          {admin && (
            <Link href={`/runde/${round.code}/admin/results`} className={cn(textLink, textLinkFocus, 'mt-2 gap-2 text-sm')}>
              <Download className="size-4" aria-hidden />
              Urkunden, Excel und Fotos
            </Link>
          )}
        </>
      )}
      {/* Live results off: nothing is loaded, so nothing can leak – the page keeps polling and flips at the end */}
      {canSeeLiveResults(round) ? (
        <ResultsSection round={round} isAdmin={admin} reviewFor={participant?.id ?? null} withStats />
      ) : (
        <p role="status" className={cn(marginNote, 'mt-10')}>
          {LIVE_RESULTS_HIDDEN_HINT}
        </p>
      )}
    </PageShell>
  )
}
