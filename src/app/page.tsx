import { Suspense } from 'react'
import Link from 'next/link'
import { CornerTree } from '@/components/tree-mark'
import { JoinByCodeForm } from '@/components/join-by-code-form'
import { textLink, textLinkFocus } from '@/components/styles'
import { RoundDeletedNote } from '@/components/round-deleted-note'
import { SITE_FRAME_CLASSES } from '@/lib/site-frame'
import { cn } from '@/lib/utils'

/** Laptop: host actions as large rows instead of small text links */
const hostLink = cn(
  textLink,
  textLinkFocus,
  'group lg:h-16 lg:w-full lg:justify-between lg:border-b lg:border-border lg:font-display lg:text-2xl lg:no-underline lg:hover:text-fir lg:focus-visible:text-fir',
)

/** How an evening works – wide screens only, that's usually where the host sits. */
const STEPS = [
  'Kriterien wählen – Bäume vorher oder unterwegs eintragen',
  'Gäste scannen den QR-Code oder tippen den Code',
  'Alle bewerten mit Sternen, die Ergebnisse laufen live mit',
  'Am Ende auflösen – mit Podest und Lob',
]

function Arrow() {
  return (
    <span
      aria-hidden
      className="hidden text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-fir motion-reduce:transition-none lg:inline"
    >
      →
    </span>
  )
}

export default function HomePage() {
  return (
    // Phone: narrow sheet. Laptop: opened up into two columns instead of a centered card
    <main className={cn('mx-auto w-full pt-6 pb-32 lg:pt-4 lg:pb-16', SITE_FRAME_CLASSES.page)}>
      <div className="relative">
        <CornerTree />

        {/* The logo (tree mark) lives in the site header – same spot on every page */}
        <div className="lg:mt-34 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <section aria-labelledby="join-heading" className="relative mt-30 lg:mt-0">
            {/* After deleting a round – client-only, so the page itself stays static */}
            <Suspense fallback={null}>
              <RoundDeletedNote className="mb-8" />
            </Suspense>
            <p className="text-sm text-muted-foreground">Eingeladen?</p>
            <h1
              id="join-heading"
              className="mt-1 font-display text-4xl leading-[1.08] font-medium tracking-tight md:text-5xl lg:max-w-[14ch] lg:text-6xl lg:leading-[1.02]"
            >
              Gib den Code vom Organisator ein.
            </h1>
            <JoinByCodeForm className="mt-6 lg:mt-10 lg:max-w-md" layout="row" />
          </section>

          <section
            aria-labelledby="host-heading"
            className="mt-20 border-t border-border pt-5 lg:mt-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12"
          >
            <h2 id="host-heading" className="text-sm text-muted-foreground">
              Du lädst selbst ein?
            </h2>
            <div className="mt-1 flex flex-wrap gap-x-8 lg:mt-3 lg:flex-col lg:border-t lg:border-border">
              <Link href="/new" className={hostLink}>
                Lob-Runde erstellen
                <Arrow />
              </Link>
              <Link href="/manage" className={hostLink}>
                Runde verwalten
                <Arrow />
              </Link>
            </div>

            <div className="mt-14 hidden lg:block">
              <h3 className="text-sm text-muted-foreground">So läuft ein Abend</h3>
              <ol className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
                {STEPS.map((step, i) => (
                  <li key={step} className="flex gap-3">
                    <span className="w-3 shrink-0">{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
