import { createHash, randomUUID } from 'node:crypto'
import { getSupabase } from '@/db/supabase'
import { getRound } from '@/lib/data'
import { treeCard, treeCardFilename, type TreeCard } from '@/lib/runde/tree-card'
import { downloadLogo } from '@/server/logo'
import { listTreePraise, loadResults } from '@/server/results-data'
import { downloadPhotoDataUrl, titlePhotoPath } from '@/server/tree-photos'
import { treeCardImage } from './tree-card-image'

// Same caching rules as the ranking image (../../../image/route.tsx): never keep a 404, revalidate the PNG
const NO_STORE = { 'Cache-Control': 'private, no-store' }
const REVALIDATE = { 'Cache-Control': 'private, no-cache' }
const ETAG_SALT = randomUUID()

/** Hash of everything the image shows. A new logo or title photo has a new path, so it changes the ETag. */
function etagFor(card: TreeCard, filename: string, logoPath: string | null, photoPath: string | null): string {
  const hash = createHash('sha256')
    .update(ETAG_SALT)
    .update(JSON.stringify(card))
    .update(filename)
    .update(`logo:${logoPath ?? ''}`)
    .update(`photo:${photoPath ?? ''}`)
  return `"${hash.digest('base64url').slice(0, 27)}"`
}

function matches(ifNoneMatch: string | null, etag: string): boolean {
  return Boolean(ifNoneMatch?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag))
}

// One render per Steckbrief, shared by all requests; only a few recent ones are kept
const MAX_RENDERS = 24
/** `missing`: logo or photo could not be loaded – the image was made without it and isn't kept */
type Rendered = { png: ArrayBuffer; missing: boolean }
const renders = new Map<string, Promise<Rendered>>()

async function renderCard(card: TreeCard, logoPath: string | null, photoPath: string | null): Promise<Rendered> {
  const sb = getSupabase()
  // Logo and photo are decoration: when one can't be loaded, the image is made without it
  const [logo, photo] = await Promise.all([
    logoPath ? downloadLogo(sb, logoPath) : null,
    photoPath ? downloadPhotoDataUrl(sb, photoPath) : null,
  ])
  const png = await treeCardImage(card, logo, photo).then((res) => res.arrayBuffer())
  return { png, missing: (logoPath !== null && logo === null) || (photoPath !== null && photo === null) }
}

function render(etag: string, card: TreeCard, logoPath: string | null, photoPath: string | null): Promise<Rendered> {
  const cached = renders.get(etag)
  if (cached) {
    renders.delete(etag)
    renders.set(etag, cached)
    return cached
  }
  const rendered = renderCard(card, logoPath, photoPath)
  renders.set(etag, rendered)
  const forget = () => {
    if (renders.get(etag) === rendered) renders.delete(etag)
  }
  rendered.then((r) => r.missing && forget(), forget)
  if (renders.size > MAX_RENDERS) renders.delete(renders.keys().next().value!)
  return rendered
}

/**
 * A tree's "Steckbrief" as a PNG to share – only once the round is finished. Unlike the ranking image it
 * shows a photo: the tree's title photo (its oldest). Praise appears without names, as on the results page.
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string; nr: string }> }) {
  const { code, nr } = await params
  if (!/^[1-9]\d{0,2}$/.test(nr)) return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  const round = await getRound(code)
  if (!round || round.status !== 'finished') {
    return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  }

  const sb = getSupabase()
  const [results, praise] = await Promise.all([loadResults(sb, round.id), listTreePraise(sb, round.id)])
  const tree = results.trees.find((t) => t.position === Number(nr))
  if (!tree) return new Response('Nicht gefunden', { status: 404, headers: NO_STORE })
  const card = treeCard(results, round.scale, {
    roundName: round.name,
    date: round.createdAt,
    position: tree.position,
    praise: praise[tree.treeId] ?? [],
  })!
  const photoPath = await titlePhotoPath(sb, round.id, tree.treeId)
  const logoPath = round.logoPath ?? null
  const filename = treeCardFilename(round.name, tree.position)
  const etag = etagFor(card, filename, logoPath, photoPath)
  if (matches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers: { ...REVALIDATE, ETag: etag } })
  }

  try {
    const { png, missing } = await render(etag, card, logoPath, photoPath)
    return new Response(png, {
      headers: {
        ...REVALIDATE,
        // An image without its logo or photo must not be remembered as the complete one
        ...(missing ? {} : { ETag: etag }),
        'Content-Type': 'image/png',
        'Content-Disposition': `inline; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('Tree card image failed', error)
    return new Response('Bild konnte nicht erstellt werden', { status: 500, headers: NO_STORE })
  }
}
