import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { confirmGuestPhotoAction, createGuestPhotoUploadAction, deleteGuestPhotoAction, saveRatingAction, setOwnTreeAction } from '../../actions'
import { AdminLink } from '@/components/admin-link'
import { BottomBar } from '@/components/bottom-bar'
import { OwnTreeToggle } from '@/components/own-tree-toggle'
import { PendingRatingsSync } from '@/components/pending-ratings-sync'
import { TreeRing } from '@/components/tree-ring'
import { RatingForm } from '@/components/rating-form'
import { backLink, marginNote } from '@/components/styles'
import { RoundSplit } from '@/components/round-split'
import { GuardedLink, UnsavedGuardProvider } from '@/components/unsaved-guard'
import { TreeList, TreeRingStrip } from '@/components/tree-list'
import { TreePhotoGallery } from '@/components/tree-photo-gallery'
import { TreeSwipe } from '@/components/tree-swipe'
import { buttonVariants } from '@/components/ui/button'
import { getSupabase } from '@/db/supabase'
import { isAdmin } from '@/lib/auth/admin-session'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { requireRound } from '@/lib/data'
import { parsePosition } from '@/lib/search-params'
import { treeTitle } from '@/lib/runde/display'
import { countDone, isDone, progressVerb } from '@/lib/runde/progress'
import { canAddPhoto, canRate } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'
import { listCriteria } from '@/server/criteria'
import { getTreeListItems } from '@/server/participant-view'
import { getLastDrinks, getRating } from '@/server/ratings'
import { photoGalleries } from '@/server/tree-photos'
import { getTreeByPosition } from '@/server/trees'

// The number in the tab title
export async function generateMetadata({ params }: { params: Promise<{ nr: string }> }): Promise<Metadata> {
  const { nr } = await params
  return /^\d{1,3}$/.test(nr) ? { title: `Baum #${Number(nr)}` } : {}
}

type Props = { params: Promise<{ code: string; nr: string }>; searchParams: Promise<{ saved?: string; from?: string }> }

export default async function TreePage({ params, searchParams }: Props) {
  const { code, nr } = await params
  const { saved, from } = await searchParams
  const position = parsePosition(nr)
  if (position === undefined) notFound()
  const round = await requireRound(code, `/baum/${position}`)

  // Tree and criteria only need the round: load them alongside the session check, not after it
  const [participant, tree, criteria, admin] = await Promise.all([
    getCurrentParticipant(round),
    getTreeByPosition(getSupabase(), round.id, position),
    listCriteria(getSupabase(), round.id),
    isAdmin(round),
  ])
  if (!participant) redirect(`/runde/${round.code}`)
  // ?ended=1 lets the results page explain why the guest landed there
  if (round.status === 'finished') redirect(`/runde/${round.code}/ergebnis?ended=1`)
  if (!canRate(round.status)) redirect(`/runde/${round.code}`)
  if (!tree) notFound()

  const [items, existing, galleries, lastDrinks] = await Promise.all([
    getTreeListItems(getSupabase(), round, participant.id),
    getRating(getSupabase(), participant.id, tree.id),
    // Only this tree's photos; the organizer may delete all of them, a guest their own
    photoGalleries(getSupabase(), round.id, { isAdmin: admin, participantId: participant.id }, tree.id),
    getLastDrinks(getSupabase(), participant.id),
  ])
  const gallery = galleries[tree.id] ?? { count: 0, photos: [] }
  // Drinks are cumulative: a new rating starts at the guest's last count, a saved one keeps its own
  const drinks = existing ?? lastDrinks
  const { title, facts, description } = treeTitle(tree)
  const savedPosition = parsePosition(saved)
  // Where we came from (saved or swiped) decides the direction the tree arrives from
  const cameFrom = Number(saved ?? from)
  const arrival = cameFrom === position - 1 ? 'arrive-next' : cameFrom === position + 1 ? 'arrive-prev' : undefined
  const treeHref = (n: number) => `/runde/${round.code}/baum/${n}?from=${position}`
  const doneCount = countDone(items)
  const ownPosition = items.find((i) => i.state === 'own')?.position
  const isOwn = ownPosition === position
  const nextOpen = items.find((i) => i.position > position && !isDone(i.state)) ?? items.find((i) => !isDone(i.state))

  return (
    // One unsaved-stars state for the swipe, the ring strip, the list and "Alle Bäume"; fresh per tree
    <UnsavedGuardProvider key={position}>
      <RoundSplit aside={<TreeList items={items} currentPosition={position} savedPosition={savedPosition} />}>
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <GuardedLink href={`/runde/${round.code}`} className={cn(backLink, 'lg:hidden')}>
            ‹ Alle Bäume
          </GuardedLink>
          <div className="ml-auto flex items-center gap-4">
            <AdminLink code={round.code} />
            <span>
              <span className="font-mono">
                {doneCount} / {items.length}
              </span>{' '}
              {progressVerb(items)}
            </span>
          </div>
        </div>
        <TreeRingStrip items={items} currentPosition={position} savedPosition={savedPosition} />

        {savedPosition && (
          <p role="status" className={cn(marginNote, 'mt-4')}>
            Baum #{savedPosition} gespeichert.
          </p>
        )}

        {/* Remounted per tree so the arrival plays again after every save or swipe */}
        <TreeSwipe
          key={position}
          className={arrival}
          prevHref={position > 1 ? treeHref(position - 1) : undefined}
          nextHref={position < items.length ? treeHref(position + 1) : undefined}
        >
          <header className="mt-6 flex items-center gap-4">
            <TreeRing seed={position} size={96} className="-ml-2">
              <span className="font-display text-4xl font-medium">{position}</span>
            </TreeRing>
            <div className="min-w-0">
              <h1 className="font-display text-3xl leading-[1.1] font-medium tracking-tight break-words hyphens-auto md:text-4xl">
                {/* The number is drawn in the ring only */}
                <span className="sr-only">Baum #{position}: </span>
                {title}
              </h1>
              {facts && <p className="mt-1 text-sm text-muted-foreground">{facts}</p>}
              {description && <p className="mt-1 text-sm text-pretty break-words text-muted-foreground">{description}</p>}
              {/* One own tree per guest: once marked, the other trees don't offer it any more */}
              {ownPosition === undefined && (
                <OwnTreeToggle action={setOwnTreeAction.bind(null, round.code, tree.id)} own={false} className="-mb-3" />
              )}
            </div>
          </header>

          {/* Where the button was, above the photos: the answer to the tap has to be in view */}
          {isOwn && (
            <section aria-labelledby="own-tree-heading" className={cn(marginNote, 'mt-5')}>
              <h2 id="own-tree-heading" className="text-base font-medium text-foreground">
                Das ist dein Baum
              </h2>
              <p className="mt-0.5 text-pretty">
                Den bewerten die anderen. Für dich zählt er als besucht.
                {existing && ' Deine Sterne von vorhin zählen nicht mit.'}
              </p>
              <OwnTreeToggle action={setOwnTreeAction.bind(null, round.code, tree.id)} own className="-mb-2" />
            </section>
          )}

          <TreePhotoGallery
            treeName={title}
            gallery={gallery}
            canAdd={canAddPhoto(round.status)}
            upload={{
              create: createGuestPhotoUploadAction.bind(null, round.code, tree.id),
              confirm: confirmGuestPhotoAction.bind(null, round.code, tree.id),
            }}
            remove={deleteGuestPhotoAction.bind(null, round.code)}
            className="mt-6 lg:max-w-md"
          />

          {isOwn ? (
            <BottomBar>
              <PendingRatingsSync code={round.code} noteClassName="mb-3" />
              <Link
                href={nextOpen?.href ?? `/runde/${round.code}`}
                className={cn(buttonVariants({ size: 'main' }), 'lg:px-8')}
              >
                <span className="min-w-0 truncate">{nextOpen ? `Weiter mit ${nextOpen.title}` : 'Alle Bäume ansehen'}</span>
              </Link>
            </BottomBar>
          ) : (
            <RatingForm
              key={tree.id}
              action={saveRatingAction.bind(null, round.code, tree.id, tree.position)}
              criteria={criteria.map(({ id, name, scaleMin, scaleMax, bonus }) => ({ id, name, scaleMin, scaleMax, bonus }))}
              initialValues={existing?.values ?? {}}
              initialPraise={existing?.praise ?? ''}
              initialBeer={drinks?.beer ?? null}
              initialSchnaps={drinks?.schnaps ?? null}
              initialBeerName={existing?.beerName ?? null}
              initialSchnapsName={existing?.schnapsName ?? null}
              isLast={position === items.length}
              // Without network the rating waits on the phone; the sync sends it (and others) later
              offline={{ code: round.code, treeId: tree.id, position: tree.position, guest: participant.id }}
              barNotes={<PendingRatingsSync code={round.code} exceptTreeId={tree.id} noteClassName="mb-3" />}
            />
          )}
        </TreeSwipe>
      </RoundSplit>
    </UnsavedGuardProvider>
  )
}
