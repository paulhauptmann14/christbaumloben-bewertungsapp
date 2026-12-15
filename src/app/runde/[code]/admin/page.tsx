import type { Metadata } from 'next'
import Link from 'next/link'
import { CopyLinkButton } from '@/components/admin/copy-link-button'
import { HostStatusControl } from '@/components/admin/host-status-control'
import { CopyCodeButton } from '@/components/copy-code-button'
import { JoinQr } from '@/components/join-qr'
import { marginNote, textLink, textLinkFocus } from '@/components/styles'
import { getSupabase } from '@/db/supabase'
import { ADMIN_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { getJoinUrl } from '@/lib/base-url'
import { getAdminRound } from '@/lib/data'
import { joinQrSvg } from '@/lib/qr'
import { cn } from '@/lib/utils'
import { countTrees } from '@/server/trees'

export const metadata: Metadata = { title: 'Teilen · Verwaltung' }

export default async function SharePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  const url = await getJoinUrl(round.code)
  const svg = await joinQrSvg(url)
  const treeCount = round.status === 'setup' ? await countTrees(getSupabase(), round.id) : 0

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,360px)_1fr] lg:items-start lg:gap-12">
      <JoinQr svg={svg} url={url} className="mx-auto w-full max-w-[280px] rounded-xl lg:max-w-[360px]" />
      <div className="grid gap-6">
        <div>
          <p className="text-sm text-muted-foreground">Code</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-mono text-4xl tracking-[0.3em]">{round.code}</p>
            <CopyCodeButton code={round.code} size="lg" />
          </div>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Link</p>
          <p className="mt-1 text-sm break-all">{url}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyLinkButton url={url} />
          </div>
          <Link
            href={`/runde/${round.code}/tisch`}
            target="_blank"
            className={cn('mt-2', textLink)}
          >
            Tisch-Ansicht öffnen
          </Link>
          <p className="text-sm text-muted-foreground">Für ein iPad oder einen Fernseher am Tisch – ohne Beitritt.</p>
        </div>
        {round.status === 'setup' && (
          // Right after creating: how to get back in tomorrow, and what comes next
          <div className={marginNote}>
            <p>
              Merk dir den Code <span className="font-mono font-medium text-foreground">{round.code}</span> und deine
              PIN. Auf diesem Gerät bleibst du {ADMIN_SESSION_DAYS} Tage angemeldet.
            </p>
            {treeCount === 0 ? (
              <p>
                Bäume kannst du vorher eintragen oder unterwegs, direkt aus der Baumliste.{' '}
                <Link
                  href={`/runde/${round.code}/admin/trees`}
                  className={cn(textLink, textLinkFocus, 'text-foreground')}
                >
                  Jetzt Bäume eintragen
                </Link>
              </p>
            ) : (
              <p className="mt-1">Wenn alle da sind: Runde starten.</p>
            )}
          </div>
        )}
        <HostStatusControl round={round} />
      </div>
    </div>
  )
}
