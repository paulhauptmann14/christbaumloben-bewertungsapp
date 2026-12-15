import type { Metadata } from 'next'
import { AutoRefresh } from '@/components/auto-refresh'
import { ResultsSection } from '@/components/results-section'
import { getAdminRound } from '@/lib/data'

export const metadata: Metadata = { title: 'Ergebnisse · Verwaltung' }

export default async function AdminResultsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  return (
    <>
      {round.status !== 'finished' && <AutoRefresh />}
      <ResultsSection round={round} isAdmin />
    </>
  )
}
