import type { Metadata } from 'next'
import { DeleteRound } from '@/components/admin/delete-round'
import { LiveResultsSwitch } from '@/components/admin/live-results-switch'
import { RoundLogoInput } from '@/components/admin/round-logo-input'
import { SignOut } from '@/components/admin/sign-out'
import { SettingsForm } from '@/components/admin/settings-form'
import { HostStatusControl } from '@/components/admin/host-status-control'
import { marginNote } from '@/components/styles'
import { getAdminRound } from '@/lib/data'
import { formatDate } from '@/lib/format-date'
import { getSupabase } from '@/db/supabase'
import { roundLogoUrl } from '@/server/logo'
import { RETENTION_DAYS, deletionDate } from '@/lib/runde/retention'

export const metadata: Metadata = { title: 'Allgemein · Verwaltung' }

export default async function GeneralPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const logoUrl = await roundLogoUrl(getSupabase(), round)
  return (
    <div className="grid max-w-xl gap-10">
      <HostStatusControl round={round} />
      <SettingsForm
        code={round.code}
        name={round.name}
        description={round.description}
      />
      <LiveResultsSwitch code={round.code} enabled={round.liveResults} />
      <RoundLogoInput code={round.code} currentUrl={logoUrl} />
      <SignOut code={round.code} />
      <div className="grid gap-3">
        <p className={marginNote}>
          Wird am {formatDate(deletionDate(round.createdAt))} automatisch gelöscht – {RETENTION_DAYS} Tage nach dem
          Erstellen, mit allen Bäumen, Gästen und Bewertungen.
        </p>
        <DeleteRound code={round.code} />
      </div>
    </div>
  )
}
