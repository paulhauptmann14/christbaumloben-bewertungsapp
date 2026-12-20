import type { Metadata } from 'next'
import Link from 'next/link'
import { Download, Printer } from 'lucide-react'
import { AutoRefresh } from '@/components/auto-refresh'
import { ResultsSection } from '@/components/results-section'
import { textLink, textLinkFocus } from '@/components/styles'
import { getAdminRound } from '@/lib/data'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Ergebnisse · Verwaltung' }

const exportLink = cn(textLink, textLinkFocus, 'gap-2 text-sm')

export default async function AdminResultsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  return (
    <>
      {round.status !== 'finished' && <AutoRefresh />}
      {/* For the organizer's records: live figures in every status */}
      <div className="flex flex-wrap gap-x-8">
        {/* A plain link: the route answers with a download, no page to prefetch */}
        <a href={`/runde/${round.code}/admin/results/export.csv`} download className={exportLink}>
          <Download className="size-4" aria-hidden />
          Als Tabelle herunterladen
        </a>
        <Link href={`/runde/${round.code}/admin/results/print`} className={exportLink}>
          <Printer className="size-4" aria-hidden />
          Druckansicht
        </Link>
      </div>
      <ResultsSection round={round} isAdmin />
    </>
  )
}
