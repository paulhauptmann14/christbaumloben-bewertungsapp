import { RoundLogo } from '@/components/round-logo'
import { TreePhoto } from '@/components/tree-photo'
import { TreeRing } from '@/components/tree-ring'
import { JoinQr } from '@/components/join-qr'
import { SCALES, type Scale } from '@/lib/runde/presets'
import { formatScaled, formatScore, type TreeResult } from '@/lib/runde/results'
import type { RoundStatus } from '@/lib/runde/rules'
import type { RingState } from '@/lib/runde/progress'
import { SITE_FRAME_CLASSES } from '@/lib/site-frame'
import { cn } from '@/lib/utils'
import { RoundDescription } from '@/components/round-description'

/** A special award for the big screen: title, tree name(s) and the criterion average */
export type TableAward = { title: string; names: string; average: number }

type TableTree = { id: string; position: number; title: string; ratingCount: number; /** Guests who won't rate it: it is their own */ owners?: number }

/**
 * Big-screen view for the table (iPad, TV): join QR before the start, progress while round,
 * podium at the end. Public with the code alone – so it never shows guest names or live scores.
 */
export function TableView({
  name,
  description,
  logoUrl,
  code,
  status,
  joinUrl,
  qrSvg,
  guests,
  trees,
  podium,
  awards,
  scale,
  photos,
}: {
  name: string
  description: string | null
  /** The round's logo (signed URL); none: nothing is shown */
  logoUrl?: string | null
  code: string
  status: RoundStatus
  joinUrl: string
  qrSvg: string
  guests: number
  trees: TableTree[]
  podium: TreeResult[] | null
  awards?: TableAward[]
  scale: Scale
  /** Signed photo URLs by tree ID */
  photos?: Record<string, string>
}) {
  return (
    <main className={cn('mx-auto w-full pt-4 pb-16 sm:pt-8', SITE_FRAME_CLASSES.table)}>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div className="min-w-0">
          <RoundLogo url={logoUrl} alt="" size="lg" className="mb-3" />
          <h1 className="font-display text-4xl leading-[1.05] font-medium tracking-tight md:text-5xl lg:text-7xl">
            {name}
          </h1>
          <RoundDescription text={description} className="mt-3 lg:text-xl" />
        </div>
        <p className="text-muted-foreground lg:text-lg">{guests === 1 ? '1 Gast dabei' : `${guests} Gäste dabei`}</p>
      </header>

      {status === 'setup' && <Waiting code={code} joinUrl={joinUrl} qrSvg={qrSvg} />}
      {status === 'active' && <Progress code={code} joinUrl={joinUrl} qrSvg={qrSvg} guests={guests} trees={trees} photos={photos} />}
      {status === 'finished' && podium && <Podium trees={podium} awards={awards ?? []} scale={scale} photos={photos} />}
    </main>
  )
}

function Code({ code, className }: { code: string; className?: string }) {
  return (
    <p className={cn('font-mono tracking-[0.3em]', className)}>
      <span className="sr-only">Code </span>
      {code}
    </p>
  )
}

function Waiting({ code, joinUrl, qrSvg }: { code: string; joinUrl: string; qrSvg: string }) {
  return (
    <section className="mt-10 grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:mt-16 lg:gap-20">
      <div>
        <p className="font-display text-3xl leading-tight text-balance md:text-4xl lg:text-5xl">Scanne den Code und mach mit.</p>
        <p className="mt-6 text-muted-foreground lg:text-lg">Oder öffne die Startseite und tippe den Code ein:</p>
        <Code code={code} className="mt-2 text-5xl lg:text-7xl" />
        <p className="mt-4 text-sm break-all text-muted-foreground">{joinUrl}</p>
      </div>
      <JoinQr svg={qrSvg} url={joinUrl} className="w-full max-w-[420px] justify-self-center md:justify-self-end" />
    </section>
  )
}

/** `expected`: guests who can rate this tree (all but its owners) */
function ringState(count: number, expected: number, guests: number): RingState {
  if (guests > 0 && count >= expected) return 'done'
  return count === 0 ? 'open' : 'incomplete'
}

function Progress({
  code,
  joinUrl,
  qrSvg,
  guests,
  trees,
  photos,
}: {
  code: string
  joinUrl: string
  qrSvg: string
  guests: number
  trees: TableTree[]
  photos?: Record<string, string>
}) {
  const rated = trees.map((w) => {
    const expected = Math.max(0, guests - (w.owners ?? 0))
    return { ...w, expected, rated: Math.min(w.ratingCount, expected) }
  })
  const done = rated.reduce((sum, w) => sum + w.rated, 0)
  const total = rated.reduce((sum, w) => sum + w.expected, 0)
  return (
    <section className="mt-10 lg:mt-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h2 className="text-sm text-muted-foreground lg:text-base">So weit sind wir</h2>
          <p className="mt-1 font-display text-3xl lg:text-5xl">
            {done} von {total} Bewertungen
          </p>
        </div>
        {/* Late arrivals can still join */}
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Noch nicht dabei?</p>
            <Code code={code} className="mt-1 text-2xl" />
          </div>
          <JoinQr svg={qrSvg} url={joinUrl} className="w-28 p-2 lg:w-36" />
        </div>
      </div>

      <ol className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:mt-14 lg:grid-cols-4 xl:grid-cols-5">
        {rated.map((w) => (
          <li key={w.id} className="flex flex-col items-center text-center">
            <TreePhoto url={photos?.[w.id]} alt={w.title} variant="wide" className="mb-3 max-w-[200px]" />
            <TreeRing seed={w.position} state={ringState(w.rated, w.expected, guests)} size={140}>
              <span className="font-display text-5xl font-medium">{w.position}</span>
            </TreeRing>
            <p className="mt-3 w-full truncate font-display text-xl">{w.title}</p>
            <p className="text-sm text-muted-foreground">
              {w.rated} von {w.expected}
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Podium({ trees, awards, scale, photos }: { trees: TreeResult[]; awards: TableAward[]; scale: Scale; photos?: Record<string, string> }) {
  const ranked = trees.filter((w) => w.rank !== null)
  if (ranked.length === 0) {
    return <p className="mt-16 font-display text-3xl text-muted-foreground">Keine Bewertungen abgegeben.</p>
  }
  const [winner, ...rest] = ranked
  const max = SCALES[scale].max
  // With bonus points the score can pass the maximum: "von 5" would be wrong
  const withBonus = ranked.some((w) => (w.bonus ?? 0) > 0)

  return (
    <section className="mt-10 lg:mt-14">
      <h2 className="text-sm text-muted-foreground lg:text-base">Schönster Baum</h2>
      <div className="mt-6 flex flex-col items-start gap-8 md:flex-row md:items-center lg:gap-14">
        <TreeRing seed={winner.position} size={260} animation="soak" delayMs={300}>
          <span className="flex flex-col items-center">
            <span className="font-display text-8xl font-medium">{formatScaled(winner.score, scale)}</span>
            <span className="text-muted-foreground">{withBonus ? 'inkl. Zusatz' : `von ${max}`}</span>
          </span>
        </TreeRing>
        <div className="min-w-0">
          <p className="text-lg font-medium text-gold-ink lg:text-xl">Platz {winner.rank}</p>
          <p className="text-muted-foreground lg:text-lg">{winner.label}</p>
          <p className="reveal-up font-display text-4xl leading-tight font-medium md:text-5xl lg:text-7xl" style={{ animationDelay: '700ms' }}>
            {winner.name}
          </p>
          {winner.description && <p className="mt-1 text-sm text-pretty break-words text-muted-foreground lg:text-lg">{winner.description}</p>}
        </div>
      </div>
      <TreePhoto url={photos?.[winner.treeId]} alt={winner.name} variant="wide" className="mt-8 max-h-96 max-w-xl lg:max-h-[28rem]" />

      {awards.length > 0 && (
        <section aria-labelledby="table-awards-heading" className="mt-12 lg:mt-16">
          <h2 id="table-awards-heading" className="text-sm text-muted-foreground lg:text-base">
            Sonderpreise
          </h2>
          <ul className="mt-3 grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-12">
            {awards.map((award) => (
              <li key={award.title} className="flex items-baseline justify-between gap-5 border-b border-border py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gold-ink lg:text-base">{award.title}</p>
                  <p className="font-display text-xl leading-tight break-words text-pretty lg:text-2xl">{award.names}</p>
                </div>
                <p className="shrink-0 tabular-nums text-muted-foreground lg:text-lg">
                  <span className="sr-only">Durchschnitt </span>Ø {formatScore(award.average)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {rest.length > 0 && (
        <ol className="mt-12 grid grid-cols-1 border-t border-border sm:grid-cols-2 sm:gap-x-12 lg:mt-16">
          {rest.map((w) => (
            <li key={w.treeId} className="flex items-center gap-5 border-b border-border py-4">
              <span className="w-16 shrink-0 font-medium text-gold-ink lg:text-lg">Platz {w.rank}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-2xl lg:text-3xl">{w.name}</p>
                {w.name && <p className="truncate text-sm text-muted-foreground">{w.label}</p>}
              </div>
              <span className="font-display text-3xl font-medium lg:text-4xl">{formatScaled(w.score, scale)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
