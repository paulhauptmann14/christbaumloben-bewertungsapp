import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { rejoinAction } from '../../actions'
import { BottomBar } from '@/components/bottom-bar'
import { PageShell } from '@/components/page-shell'
import { RejoinForm } from '@/components/rejoin-form'
import { marginNote } from '@/components/styles'
import { IntroNote, RoundIntro } from '@/components/round-intro'
import { buttonVariants } from '@/components/ui/button'
import { getSupabase } from '@/db/supabase'
import { getCurrentParticipant } from '@/lib/auth/participant-session'
import { requireRound } from '@/lib/data'
import { getSessionSecret } from '@/lib/env'
import { roundLogoUrl } from '@/server/logo'
import { LIMITS } from '@/lib/limits'
import { cn } from '@/lib/utils'
import { findRejoinParticipant } from '@/server/participants'

// The token is a key to the guest's seat: keep it out of search engines and Referer headers
export const metadata: Metadata = {
  title: 'Zurück zur Runde',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

type Props = { params: Promise<{ code: string; token: string }> }

/**
 * Personal link the host sends a guest who lost their seat (new phone, cleared cookies).
 * Opening it only asks – link previews in messengers fetch it too; the button signs in.
 */
export default async function RejoinPage({ params }: Props) {
  const { code, token } = await params
  const round = await requireRound(code, `/rejoin/${encodeURIComponent(token)}`)
  if (round.status === 'finished') redirect(`/runde/${round.code}/ergebnis`)

  const [guest, current] = await Promise.all([
    token.length <= LIMITS.rejoinLink ? findRejoinParticipant(getSupabase(), round.id, token, getSessionSecret()) : null,
    getCurrentParticipant(round),
  ])

  if (!guest) {
    // No names here: an invalid link must not tell who it once belonged to
    return (
      <PageShell>
        <RoundIntro kicker={round.name} title="Dieser Link gilt nicht mehr." sentence>
          <IntroNote>Frag den Organisator nach einem neuen – oder tritt neu bei.</IntroNote>
        </RoundIntro>
        <BottomBar>
          <Link href={`/runde/${round.code}`} className={cn(buttonVariants({ size: 'main' }))}>
            Zur Runde
          </Link>
        </BottomBar>
      </PageShell>
    )
  }

  // Already this guest on this device – nothing to confirm
  if (current?.id === guest.id) redirect(`/runde/${round.code}`)

  return (
    <PageShell>
      <RoundIntro
        kicker="Willkommen zurück"
        title={round.name}
        description={round.description}
        logoUrl={await roundLogoUrl(getSupabase(), round)}
      >
        <p className="relative mt-6 max-w-[34ch]">
          Du machst als <strong className="font-semibold">{guest.name}</strong> weiter – mit allem, was du schon
          bewertet hast.
        </p>
        {current && (
          <p className={cn(marginNote, 'relative mt-4 max-w-[40ch]')}>
            Auf diesem Gerät bist du gerade als {current.name} dabei. Danach bist du hier {guest.name}.
          </p>
        )}
        <RejoinForm action={rejoinAction.bind(null, round.code, token)} name={guest.name} />
      </RoundIntro>
    </PageShell>
  )
}
