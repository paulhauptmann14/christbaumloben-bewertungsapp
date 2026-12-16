import type { Metadata } from 'next'
import { AdminGuide } from '@/components/admin/admin-guide'
import { getAdminRound } from '@/lib/data'

export const metadata: Metadata = { title: 'Anleitung · Verwaltung' }

export default async function GuidePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  // Every admin page checks on its own – the layout alone doesn't protect RSC requests
  const round = await getAdminRound(code)
  return <AdminGuide code={round.code} />
}
