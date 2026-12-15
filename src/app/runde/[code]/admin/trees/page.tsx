import type { Metadata } from 'next'
import { TreeManager } from '@/components/admin/tree-manager'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { canEditStructure } from '@/lib/runde/rules'
import { listTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Bäume · Verwaltung' }

export default async function TreesPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const trees = await listTrees(getSupabase(), round.id)
  return (
    <TreeManager
      code={round.code}
      locked={!canEditStructure(round.status)}
      trees={trees.map(({ id, position, name, species, heightCm, description }) => ({
        id,
        position,
        name,
        species,
        heightCm,
        description,
      }))}
    />
  )
}
