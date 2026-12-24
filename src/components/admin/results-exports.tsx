import type { ReactNode } from 'react'
import Link from 'next/link'
import { Award, FileSpreadsheet, Printer, Table } from 'lucide-react'
import type { ZipPhoto } from '@/components/admin/photo-zip'
import { PhotoZipButton } from '@/components/admin/photo-zip-button'
import { textLink, textLinkFocus } from '@/components/styles'
import { cn } from '@/lib/utils'

const link = cn(textLink, textLinkFocus, 'gap-2')

function Export({ children, hint }: { children: ReactNode; hint: string }) {
  return (
    <li className="border-b border-border pt-1 pb-3">
      {children}
      <p className="text-sm text-pretty text-muted-foreground">{hint}</p>
    </li>
  )
}

/** Everything the organizer can take along. Certificates only once the places are final. */
export function ResultsExports({
  code,
  finished,
  photos,
  photoCount,
  photosFilename,
}: {
  code: string
  finished: boolean
  photos: ZipPhoto[]
  /** All photos of the round, including any whose URL is missing in `photos` */
  photoCount: number
  photosFilename: string
}) {
  const base = `/runde/${code}/admin/results`
  return (
    <section aria-labelledby="exports-heading">
      <h2 id="exports-heading" className="font-display text-2xl font-medium">
        Zum Mitnehmen
      </h2>
      <ul className="mt-3 grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-12">
        {finished && (
          <Export hint="Mit Foto, für Platz 1 bis 3 und die Sonderpreise, je Baum eine Seite A4.">
            <Link href={`${base}/certificates`} className={link}>
              <Award className="size-4" aria-hidden />
              Urkunden
            </Link>
          </Export>
        )}
        <Export hint={finished ? 'Rangliste, Sonderpreise, Lob und Zahlen auf eigenen Blättern.' : 'Die Rangliste, wie sie gerade steht.'}>
          {/* Plain links: the routes answer with a download, no page to prefetch */}
          <a href={`${base}/export.xlsx`} download className={link}>
            <FileSpreadsheet className="size-4" aria-hidden />
            Excel-Datei
          </a>
        </Export>
        <Export hint={`Alles auf einen Blick, auch als PDF${finished ? '' : ' – noch ein Zwischenstand'}.`}>
          <Link href={`${base}/print`} className={link}>
            <Printer className="size-4" aria-hidden />
            Druckansicht
          </Link>
        </Export>
        {photoCount > 0 && (
          <Export hint={photoCount === 1 ? 'Ein Foto, als ZIP.' : `${photoCount} Fotos in einer ZIP-Datei, nach Baum benannt.`}>
            <PhotoZipButton photos={photos} total={photoCount} filename={photosFilename} />
          </Export>
        )}
        <Export hint="Die Rangliste für andere Programme.">
          <a href={`${base}/export.csv`} download className={link}>
            <Table className="size-4" aria-hidden />
            CSV-Tabelle
          </a>
        </Export>
      </ul>
    </section>
  )
}
