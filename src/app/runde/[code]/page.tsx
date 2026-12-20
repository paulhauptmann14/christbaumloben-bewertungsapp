import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { joinAction } from './actions'
import { AdminLink } from '@/components/admin-link'
import { RoundCode } from '@/components/round-code'
import { StatusControl } from '@/components/admin/status-control'
import { AutoRefresh } from '@/components/auto-refresh'
import { BottomBar } from '@/components/bottom-bar'
import { JoinForm } from '@/components/join-form'
import { PageShell } from '@/components/page-shell'
import { PendingRatingsSync } from '@/components/pending-ratings-sync'
import { RoundDescription } from '@/components/round-description'
import { RoundLogo } from '@/components/round-logo'
import { marginNote, textLink } from '@/components/styles'
import { IntroNote, RoundIntro } from '@/components/round-intro'
import { RoundSplit } from '@/components/round-split'
import { buttonVariants } from '@/components/ui/button'
import { TreeList } from '@/components/tree-list'
import { getSupabase } from '@/db/supabase'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { getRound, requireRound } from '@/lib/data'
import { parsePosition } from '@/lib/search-params'
import { countDone } from '@/lib/runde/progress'
import { NO_TREES_HINT } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'
import { roundLogoUrl } from '@/server/logo'
import { getTreeListItems } from '@/server/participant-view'
import { countTrees } from '@/server/trees'

/** The round's name – also what link previews of the invitation show. */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const round = await getRound((await params).code)
  return round ? { title: round.name } : {}
}

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ saved?: string }> }

// Main button, with a little less side padding on laptops than the standard size
const mainAction = cn(buttonVariants({ size: 'main' }), 'lg:px-8')

/** Host only (the page checks the session; hiding it elsewhere is just comfort – the page behind it checks again). */
function AddTreeLink({ code, main = false, className }: { code: string; main?: boolean; className?: string }) {
  return (
    <Link href={`/runde/${code}/baum/neu`} className={cn(main ? mainAction : textLink, className)}>
      Baum hinzufügen
    </Link>
  )
}

/** Large round name with a greeting above it – the start of every pre-round view. */
function Intro({
  kicker,
  round,
  logoUrl,
  children,
}: {
  kicker: string
  round: { name: string; description: string | null }
  logoUrl: string | null
  children?: ReactNode
}) {
  return (
    <RoundIntro kicker={kicker} title={round.name} description={round.description} logoUrl={logoUrl}>
      {children}
    </RoundIntro>
  )
}

function CodeRow({ code }: { code: string }) {
  return (
    <div className="mt-6 flex items-center gap-6">
      <RoundCode code={code} />
      <AdminLink code={code} />
    </div>
  )
}

export default async function RoundPage({ params, searchParams }: Props) {
  const { code } = await params
  const { saved } = await searchParams
  const round = await requireRound(code, '')
  // Nothing left to join or rate – with or without a seat
  if (round.status === 'finished') redirect(`/runde/${round.code}/ergebnis`)

  const [participant, admin, logoUrl] = await Promise.all([
    getCurrentParticipant(round),
    isAdmin(round),
    roundLogoUrl(getSupabase(), round),
  ])

  if (!participant) {
    return (
      <PageShell>
        <Intro kicker="Du bist eingeladen zu" round={round} logoUrl={logoUrl}>
          <JoinForm action={joinAction.bind(null, round.code)} />
        </Intro>
        <CodeRow code={round.code} />
      </PageShell>
    )
  }

  if (round.status === 'setup' && admin) {
    // The host rates along – only they can start, so don't make them wait
    return (
      <PageShell>
        <Intro kicker={`Hallo ${participant.name}`} round={round} logoUrl={logoUrl}>
          <IntroNote>Du bist Organisator. Starte die Runde, sobald alle da sind.</IntroNote>
        </Intro>
        <PendingRatingsSync code={round.code} />
        <AddTreeLink code={round.code} className="mt-2" />
        <div className="mt-6">
          <StatusControl code={round.code} status={round.status} />
        </div>
        <AdminLink code={round.code} className="mt-4" />
      </PageShell>
    )
  }

  if (round.status === 'setup') {
    const noTrees = (await countTrees(getSupabase(), round.id)) === 0
    return (
      <PageShell>
        <AutoRefresh />
        <Intro kicker={`Hallo ${participant.name}`} round={round} logoUrl={logoUrl}>
          <IntroNote>Du bist dabei. Sobald der Organisator startet, erscheinen hier die Bäume.</IntroNote>
          {noTrees && <IntroNote className="mt-2">{NO_TREES_HINT}</IntroNote>}
        </Intro>
        {/* Paused round: ratings kept on the phone wait until the host starts again */}
        <PendingRatingsSync code={round.code} />
        <CodeRow code={round.code} />
      </PageShell>
    )
  }

  const items = await getTreeListItems(getSupabase(), round, participant.id)
  const savedPosition = parsePosition(saved)
  const doneCount = countDone(items)
  const next = items.find((i) => i.state !== 'done')
  const allRated = items.length > 0 && doneCount === items.length
  // Without any tree the host's way forward is adding the first one
  const addIsMain = admin && items.length === 0

  const intro = (
    <>
      {/* New trees and the end of the round appear without reloading */}
      <AutoRefresh />
      <header>
        <div className="flex items-center justify-between gap-4">
          <p className="min-w-0 truncate text-sm text-muted-foreground">Hallo {participant.name}</p>
          <div className="-my-3 flex shrink-0 items-center gap-6">
            <RoundCode code={round.code} />
            <AdminLink code={round.code} />
          </div>
        </div>
        <RoundLogo url={logoUrl} alt="" size="sm" className="mt-3" />
        <h1 className="mt-1 font-display text-4xl md:text-5xl leading-[1.08] font-medium tracking-tight lg:text-5xl">{round.name}</h1>
        <RoundDescription text={round.description} className="mt-2" />
        <p className="mt-2 text-sm text-muted-foreground tabular-nums">
          {doneCount} von {items.length} bewertet
        </p>
        {(savedPosition || allRated) && (
          // Present on load, so screen readers announce what the save did
          <div role="status" className="mt-4 grid gap-2">
            {savedPosition && <p className={marginNote}>Baum #{savedPosition} gespeichert.</p>}
            {allRated && (
              <p className={marginNote}>Alles bewertet. Das Ergebnis steht fest, wenn der Organisator beendet.</p>
            )}
          </div>
        )}
        {/* Ratings kept on the phone without network are sent from here, too */}
        <PendingRatingsSync code={round.code} />
      </header>
    </>
  )
  const actions = (
    <BottomBar>
      <div className="grid gap-2 lg:flex">
        {addIsMain && <AddTreeLink code={round.code} main />}
        {next && (
          <Link href={next.href} className={mainAction}>
            {doneCount === 0 ? `Mit ${next.title} anfangen` : `Weiter mit ${next.title}`}
          </Link>
        )}
        {/* While trees are still open, the results are only a side path */}
        <Link
          href={`/runde/${round.code}/ergebnis`}
          className={next || addIsMain ? cn(textLink, 'justify-center lg:justify-start lg:px-4') : mainAction}
        >
          Ergebnisse ansehen
        </Link>
        {admin && !addIsMain && <AddTreeLink code={round.code} className="justify-center lg:justify-start lg:px-4" />}
      </div>
    </BottomBar>
  )
  const list = <TreeList items={items} savedPosition={savedPosition} />

  if (items.length === 0) {
    return (
      <RoundSplit aside={list}>
        {intro}
        <p className="mt-8 text-muted-foreground">{NO_TREES_HINT}</p>
        {actions}
      </RoundSplit>
    )
  }
  // On phones the list sits between header and buttons – one copy for both layouts, also in every refresh
  return (
    <RoundSplit aside={list} top={intro}>
      {actions}
    </RoundSplit>
  )
}
