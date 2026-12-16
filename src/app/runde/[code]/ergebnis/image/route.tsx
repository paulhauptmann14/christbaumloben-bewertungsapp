import { createHash, randomUUID } from 'node:crypto'
import { getSupabase } from '@/db/supabase'
import { getRound } from '@/lib/data'
import { rankingImage } from './ranking-image'
import { rankingCards, rankingImageFilename, type RankingCard } from '@/lib/runde/ranking-card'
import { downloadLogo } from '@/server/logo'
import { countParticipants } from '@/server/participants'
import { loadResults } from '@/server/results-data'

// No image yet (or anymore): never keep a copy of this answer
const NO_STORE = { 'Cache-Control': 'private, no-store' }
// A finished ranking still changes – trees can be edited, the round reopened and finished again.
// So the browser may keep the image, but asks every time; the ETag tells whether it is still current.
const REVALIDATE = { 'Cache-Control': 'private, no-cache' }

// New per process: after an update or restart, no browser gets an image in an older design
const ETAG_SALT = randomUUID()

/** Hash of everything the image shows – equal ETag, equal PNG. A new logo has a new path, so it changes the ETag. */
function etagFor(card: RankingCard, filename: string, logoPath: string | null): string {
  const hash = createHash('sha256')
    .update(ETAG_SALT)
    .update(JSON.stringify(card))
    .update(filename)
    .update(logoPath ?? '')
  return `"${hash.digest('base64url').slice(0, 27)}"`
}

function matches(ifNoneMatch: string | null, etag: string): boolean {
  return Boolean(ifNoneMatch?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag))
}

// Rendering costs ~300 ms of CPU (much more on a Raspberry Pi), and every guest's results page
// loads the image the moment the round ends: one render per image, shared by all requests.
// Only a few recent images (a round has up to a few) – an older round simply renders again.
const MAX_RENDERS = 16
/** `logoMissing`: the round has a logo but it could not be loaded – the image is made without it. */
type Rendered = { png: ArrayBuffer; logoMissing: boolean }
const renders = new Map<string, Promise<Rendered>>()

async function renderWithLogo(card: RankingCard, logoPath: string | null): Promise<Rendered> {
  // The logo is decoration: when it can't be loaded, the image is made without it
  const logo = logoPath ? await downloadLogo(getSupabase(), logoPath) : null
  const png = await rankingImage(card, {}, logo).then((res) => res.arrayBuffer())
  return { png, logoMissing: logoPath !== null && logo === null }
}

function render(etag: string, card: RankingCard, logoPath: string | null): Promise<Rendered> {
  const cached = renders.get(etag)
  if (cached) {
    // Most recently used goes last, so it's evicted last
    renders.delete(etag)
    renders.set(etag, cached)
    return cached
  }
  const rendered = renderWithLogo(card, logoPath)
  renders.set(etag, rendered)
  // A failed render is tried again on the next request, and so is an image that lacks its logo
  const forget = () => {
    if (renders.get(etag) === rendered) renders.delete(etag)
  }
  rendered.then((r) => r.logoMissing && forget(), forget)
  if (renders.size > MAX_RENDERS) renders.delete(renders.keys().next().value!)
  return rendered
}

/** The final ranking as a PNG to share – only once the round is finished. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const round = await getRound(code)
  if (!round || round.status !== 'finished') {
    return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  }

  // ?bild=n picks the image of a long ranking; none means image 1. Anything else is unknown
  const requested = new URL(request.url).searchParams.get('bild') ?? '1'
  if (!/^[1-9]\d{0,2}$/.test(requested)) return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  const page = Number(requested)

  // Whether the number is too large depends on the ranking
  const [results, guestCount] = await Promise.all([loadResults(getSupabase(), round.id), countParticipants(getSupabase(), round.id)])
  const cards = rankingCards(results, round.scale, {
    roundName: round.name,
    guestCount,
    date: round.createdAt,
  })
  const card = cards[page - 1]
  if (!card) return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  const filename = rankingImageFilename(round.name, card.page, card.pageCount)
  const logoPath = round.logoPath ?? null
  const etag = etagFor(card, filename, logoPath)
  if (matches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers: { ...REVALIDATE, ETag: etag } })
  }

  try {
    const { png, logoMissing } = await render(etag, card, logoPath)
    return new Response(png, {
      headers: {
        ...REVALIDATE,
        // An image without its logo must not be remembered as "the image with this logo"
        ETag: logoMissing ? etagFor(card, filename, null) : etag,
        'Content-Type': 'image/png',
        'Content-Disposition': `inline; filename="${filename}"`,
      },
    })
  } catch (error) {
    // e.g. missing font files – the next request tries again
    console.error('Ranking image failed', error)
    return new Response('Bild konnte nicht erstellt werden', { status: 500, headers: NO_STORE })
  }
}
