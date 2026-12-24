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
import { titlePhotoUrls } from '@/server/tree-photos'

export const metadata: Metadata = { title: 'Urkunden · Verwaltung' }

/** Long names get smaller type so the certificate stays on one page */
const nameSize = (name: string) => (name.length > 36 ? 'text-3xl' : name.length > 20 ? 'text-4xl' : 'text-5xl')

/**
 * One A4 page: the tree's title photo with the wreath of the app as a seal on its lower edge (the place in it),
 * the tree's owner, and a line to sign. Without a photo the wreath stands alone, larger. Always light (paper), in
 * the club colour of this device. The photo is uncropped and takes the height that is left, so long names and
 * several awards still fit on the page. Printed, its height follows from the width: Safari scales millimetres on
 * paper, and a fixed height ran over onto a second page.
 */
function CertificateSheet({
  certificate: c,
  round,
  logoUrl,
  photoUrl,
}: {
  certificate: Certificate
  round: { name: string; createdAt: Date; scale: Scale }
  logoUrl: string | null
  photoUrl: string | undefined
}) {
  return (
    <li
      aria-label={`${c.headline}: ${c.name}`}
      className="certificate flex aspect-[210/297] w-[186mm] flex-col items-center overflow-hidden rounded-lg border-[3px] border-fir bg-card px-12 py-12 text-center text-foreground print:aspect-[186/267] print:w-full print:break-inside-avoid print:break-after-page print:rounded-none print:last:break-after-auto"
    >
      <RoundLogo url={logoUrl} alt="" size="lg" className={cn('object-center', photoUrl ? 'mb-3 lg:h-20 lg:w-40' : 'mb-6')} />
      <p className={cn('font-display font-medium tracking-tight text-fir', photoUrl ? 'text-5xl' : 'text-6xl')}>Urkunde</p>
      <p className={cn('text-lg break-words text-muted-foreground', photoUrl ? 'mt-1' : 'mt-3')}>{round.name}</p>
      {photoUrl && (
        <div className="relative mt-4 flex min-h-0 w-full flex-1 items-end justify-center">
          {/* Not lazy: photos further down would be missing on paper */}
          {/* eslint-disable-next-line @next/next/no-img-element -- signed private URLs, see <TreePhoto> */}
          <img
            src={photoUrl}
            alt={`Baum von ${c.name}`}
            className="max-h-full max-w-full rounded-xl border-[3px] border-fir object-contain"
          />
          {/* Placed on the photo, not pulled up with a negative margin: printing lays that out differently */}
          {c.rank !== null && (
            <div className="absolute -bottom-11 left-1/2 -translate-x-1/2 rounded-full bg-card">
              <TreeRing seed={c.position} size={124}>
                <span className="font-display text-6xl font-medium">{c.rank}</span>
              </TreeRing>
            </div>
          )}
        </div>
      )}
      <div className={cn('flex w-full shrink-0 flex-col items-center', photoUrl ? (c.rank !== null ? 'pt-14 pb-6' : 'pt-6 pb-6') : 'my-auto py-6')}>
        {c.rank !== null && !photoUrl && (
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
  const [results, logoUrl, photos] = await Promise.all([
    loadResults(sb, round.id),
    roundLogoUrl(sb, round),
    titlePhotoUrls(sb, round.id),
  ])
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
          <CertificateSheet key={c.treeId} certificate={c} round={round} logoUrl={logoUrl} photoUrl={photos[c.treeId]} />
        ))}
      </ol>
    </article>
  )
}
