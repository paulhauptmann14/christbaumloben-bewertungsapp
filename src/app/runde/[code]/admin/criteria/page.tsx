import type { Metadata } from 'next'
import { CriteriaManager } from '@/components/admin/criteria-manager'
import { RatingSystem } from '@/components/admin/rating-system'
import { ScoringExplainer } from '@/components/scoring-explainer'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { marginNote } from '@/components/styles'
import { canEditStructure, canSetWeight } from '@/lib/runde/rules'
import { scoring } from '@/lib/runde/scoring'
import { countRoundRatings, listCriteria } from '@/server/criteria'

export const metadata: Metadata = { title: 'Bewertung · Verwaltung' }

export default async function CriteriaPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const criteria = await listCriteria(getSupabase(), round.id)
  const hasRatings = (await countRoundRatings(getSupabase(), round.id)) > 0
  return (
    <div className="grid grid-cols-1 gap-4">
      <RatingSystem
        code={round.code}
        scale={round.scale}
        criteria={criteria.map(({ name, weight, bonus }) => ({ name, weight, bonus }))}
        locked={!canEditStructure(round.status)}
        hasRatings={hasRatings}
      >
        <p className="text-sm text-muted-foreground">Jedes Kriterium wird mit 1–5 Sternen bewertet.</p>
        <CriteriaManager
          code={round.code}
          locked={!canEditStructure(round.status)}
          weightLocked={!canSetWeight(round.status)}
          criteria={criteria.map(({ id, name, position, bonus, weight }) => ({ id, name, position, bonus, weight }))}
        />
        <section aria-labelledby="scoring-heading" className="mt-6 max-w-xl">
          <h2 id="scoring-heading" className="text-sm font-medium">
            So wird gerechnet
          </h2>
          {round.scale !== 'five' && (
            <p className={`${marginNote} mt-2`}>
              Fügst du ein Kriterium hinzu oder entfernst eins, werden die Punkte neu verteilt, damit es weiter{' '}
              {scoring(round.scale, criteria).max} ergibt.
            </p>
          )}
          <ScoringExplainer scale={round.scale} criteria={criteria} className="mt-2" />
        </section>
      </RatingSystem>
    </div>
  )
}
