import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { NewTreeForm } from '@/components/admin/new-tree-form'
import { PageShell } from '@/components/page-shell'
import { backLink } from '@/components/styles'
import { getSupabase } from '@/db/supabase'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { getAdminRound } from '@/lib/data'
import { canAddTree } from '@/lib/runde/rules'
import { countTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Baum hinzufügen' }

/** Host only: add a tree straight from the list, also while the round runs. Static segment, so it wins over [nr]. */
export default async function NewTreePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  // The layout doesn't protect pages (RSC requests skip it): check here, like every admin page
  const round = await getAdminRound(code)
  // Nothing to add anymore: the round page leads on to the results
  if (!canAddTree(round.status)) redirect(`/runde/${round.code}`)

  const [treeCount, participant] = await Promise.all([
    countTrees(getSupabase(), round.id),
    getCurrentParticipant(round),
  ])
  // Rating the new tree right away needs a running round and the host's own seat as a guest
  const rateAlong = round.status === 'active' && participant !== null

  return (
    <PageShell>
      <Link href={`/runde/${round.code}`} className={backLink}>
        ‹ Alle Bäume
      </Link>
      <h1 className="mt-2 mb-6 font-display text-3xl leading-[1.1] font-medium tracking-tight md:text-4xl">
        Baum #{treeCount + 1} hinzufügen
      </h1>
      <NewTreeForm code={round.code} rateAlong={rateAlong} />
    </PageShell>
  )
}
