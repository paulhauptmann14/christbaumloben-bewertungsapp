import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PrintButton } from '@/components/admin/print-button'
import { RoundLogo } from '@/components/round-logo'
import { backLink } from '@/components/styles'
import { TreeRing } from '@/components/tree-ring'
import { getSupabase } from '@/db/supabase'
import { getAdminRound } from '@/lib/data'
import { formatDate } from '@/lib/format-date'
import { computeCertificates, type Certificate } from '@/lib/runde/certificates'
import { formatScaled } from '@/lib/runde/results'
import type { Scale } from '@/lib/runde/presets'
import { cn } from '@/lib/utils'
import { roundLogoUrl } from '@/server/logo'
import { loadResults } from '@/server/results-data'

export const metadata: Metadata = { title: 'Urkunden · Verwaltung' }

/** Long names get smaller type so the certificate stays on one page */
const nameSize = (name: string) => (name.length > 36 ? 'text-3xl' : name.length > 20 ? 'text-4xl' : 'text-5xl')

/**
 * One A4 page: the wreath of the app with the place in it, the tree's owner, and a line to sign. Always light
 * (paper), in the club colour of this device.
 */
function CertificateSheet({ certificate: c, round, logoUrl }: { certificate: Certificate; round: { name: string; createdAt: Date; scale: Scale }; logoUrl: string | null }) {
  return (
    <li
      aria-label={`${c.headline}: ${c.name}`}
      className="certificate flex aspect-[210/297] w-[186mm] flex-col items-center overflow-hidden rounded-lg border-[3px] border-fir bg-card px-12 py-12 text-center text-foreground print:aspect-auto print:h-[268mm] print:w-full print:break-after-page print:rounded-none print:last:break-after-auto"
    >
      <RoundLogo url={logoUrl} alt="" size="lg" className="mb-6 object-center" />
      <p className="font-display text-6xl font-medium tracking-tight text-fir">Urkunde</p>
      <p className="mt-3 text-lg break-words text-muted-foreground">{round.name}</p>
      <div className="my-auto grid w-full grid-cols-1 justify-items-center py-6">
        {c.rank !== null && (
          <TreeRing seed={c.position} size={260} className="mb-8">
            <span className="font-display text-9xl font-medium">{c.rank}</span>
          </TreeRing>
        )}
        <p className="font-display text-3xl font-medium text-gold-ink">{c.headline}</p>
        <p className={cn('mt-3 max-w-full font-display leading-tight font-medium text-balance break-words', nameSize(c.name))}>{c.name}</p>
        {c.rank !== null && (
          <p className="mt-4 text-lg">
            für {c.rank === 1 ? 'den schönsten Christbaum' : 'einen der schönsten Christbäume'}, Note {formatScaled(c.score, round.scale)}
          </p>
        )}
        {c.awards.length > 0 && <p className="mt-3 text-lg text-balance">Außerdem: {c.awards.join(', ')}</p>}
      </div>
      <div className="flex w-full items-end justify-between gap-12 text-left text-sm text-muted-foreground">
        <p>{formatDate(round.createdAt)}</p>
        <p className="w-64 border-t border-foreground pt-2">Unterschrift</p>
      </div>
    </li>
  )
}

/** Certificates for the first three places and the special awards. Checks admin access itself. */
export default async function CertificatesPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getAdminRound(code)
  // Places can still change – nothing to hand out before the end
  if (round.status !== 'finished') redirect(`/runde/${round.code}/admin/results`)
  const sb = getSupabase()
  const [results, logoUrl] = await Promise.all([loadResults(sb, round.id), roundLogoUrl(sb, round)])
  const certificates = computeCertificates(results)

  return (
    <article>
      <div className="mb-6 print:hidden">
        <Link href={`/runde/${round.code}/admin/results`} className={backLink}>
          ‹ Ergebnisse
        </Link>
        <h2 className="mt-1 font-display text-3xl leading-tight">Urkunden</h2>
        {certificates.length > 0 ? (
          <>
            <p className="mt-2 mb-4 text-muted-foreground">
              {certificates.length === 1 ? 'Eine Seite A4' : `${certificates.length} Seiten A4, eine je Baum`}. Hochformat, am
              schönsten in Farbe.
            </p>
            <PrintButton />
          </>
        ) : (
          <p className="mt-2 text-muted-foreground">Ohne Bewertungen gibt es keine Urkunden.</p>
        )}
      </div>
      {/* The sheets keep their paper size and shrink as a whole on small screens */}
      <ol className="grid gap-8 [zoom:0.46] sm:[zoom:0.75] lg:[zoom:1] print:block print:[zoom:1]">
        {certificates.map((c) => (
          <CertificateSheet key={c.treeId} certificate={c} round={round} logoUrl={logoUrl} />
        ))}
      </ol>
    </article>
  )
}
