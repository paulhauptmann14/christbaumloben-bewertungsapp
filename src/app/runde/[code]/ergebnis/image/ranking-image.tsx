/* eslint-disable @next/next/no-img-element -- ImageResponse renders plain <img> */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { CSSProperties } from 'react'
import { APP_ICON_COLORS, svgDataUri } from '@/lib/app-icon'
import { treeMarkSvg } from '@/lib/tree-mark'
import { ringPath } from '@/lib/ring-path'
import { PODIUM_ROWS, type RankingCard, type RankingCardLayout, type RankingCardTree } from '@/lib/runde/ranking-card'

export const RANKING_IMAGE_SIZE = { width: 1080, height: 1350 } as const

/** Concrete values of the light red-white theme tokens in globals.css – images can't use CSS variables. */
export const COLORS = {
  background: APP_ICON_COLORS.background,
  foreground: '#2a1517',
  mutedForeground: '#6a5759',
  accent: APP_ICON_COLORS.fir,
  gold: APP_ICON_COLORS.gold,
  // Gold dark enough for text on the paper background (--gold-ink)
  goldInk: '#7a5600',
  // --border on the background, flattened for the renderer
  border: '#edccce',
} as const

// Fonts don't depend on the request – read on first use and keep them, but only once they loaded:
// a failed read is retried on the next request. Literal paths so the standalone build (Docker)
// traces and copies the files. Their character set is CARD_CHAR in ranking-card.ts.
let fonts: Promise<Buffer[]> | undefined
export function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/newsreader-latin-500-normal.woff')),
    readFile(join(process.cwd(), 'assets/fonts/inter-latin-400-normal.woff')),
    readFile(join(process.cwd(), 'assets/fonts/inter-latin-500-normal.woff')),
  ]).catch((error) => {
    fonts = undefined
    throw error
  })
  return fonts
}

export const SERIF = 'Newsreader'
// Close to the system fonts of the app (SF Pro / Roboto); Satori can't use local fonts
export const SANS = 'Inter'

/** The tree ring from <TreeRing> as SVG – absolute dash lengths because resvg ignores pathLength. */
function ringSvg(seed: number): string {
  const rim = ringPath(seed + 3, 40.5)
  const c = 2 * Math.PI * 40.5
  const dash = (...parts: number[]) => parts.map((p) => (p * c).toFixed(1)).join(' ')
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
    `<g transform="rotate(${(seed * 47) % 360} 50 50)" stroke="${COLORS.accent}" fill="none">`,
    `<path d="${ringPath(seed, 38)}" stroke="none" fill="${COLORS.accent}" fill-opacity="0.07"/>`,
    `<path d="${ringPath(seed + 7, 37)}" stroke-opacity="0.3" stroke-width="1"/>`,
    `<path d="${rim}" stroke-opacity="0.85" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${dash(0.82, 1)}"/>`,
    `<path d="${rim}" stroke="${COLORS.gold}" stroke-opacity="0.7" stroke-width="7.5" stroke-linecap="round" stroke-dasharray="${dash(0.2, 1)}" stroke-dashoffset="${dash(-0.45)}"/>`,
    '</g>',
    '</svg>',
  ].join('')
}

export const ringUri = (seed: number) => svgDataUri(ringSvg(seed))

// The logo; bold because shared images are mostly seen shrunk to a phone's width
export const MARK_URI = svgDataUri(treeMarkSvg({ color: COLORS.accent, accentColor: COLORS.gold, bold: true }))
export const CORNER_TREE_URI = svgDataUri(treeMarkSvg({ color: COLORS.accent, accentColor: COLORS.gold }))

/** Same size in every ring of an image, from the widest score ("20,0", "100") so it stays inside the rim. */
export function scoreFontSize(maxScore: string, size: number) {
  const glyphs = Array.from(maxScore).reduce((n, c) => n + (c === ',' ? 0.3 : 1), 0)
  return Math.round(size * Math.min(0.36, 0.9 / glyphs))
}

/** The rim sits inside its square – pull it left so its edge lines up with the text column. */
const RING_INSET = 0.08

function ScoreRing({ tree, size, card }: { tree: RankingCardTree; size: number; card: RankingCard }) {
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: size,
        height: size,
        flexShrink: 0,
        marginLeft: -Math.round(size * RING_INSET),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <img src={ringUri(tree.position)} width={size} height={size} alt="" style={{ position: 'absolute', top: 0, left: 0 }} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontFamily: SERIF, fontSize: scoreFontSize(card.maxScore, size), lineHeight: 1 }}>{tree.score}</div>
        <div style={{ fontSize: Math.max(18, Math.round(size * 0.1)), color: COLORS.mutedForeground, marginTop: Math.round(size * 0.035) }}>
          {card.maxLabel}
        </div>
      </div>
    </div>
  )
}

/** One line of secondary text – the view model already shortened it to fit. */
function Muted({ text, fontSize, style }: { text: string; fontSize: number; style?: CSSProperties }) {
  return <div style={{ display: 'flex', fontSize, color: COLORS.mutedForeground, whiteSpace: 'nowrap', ...style }}>{text}</div>
}

/** Name; the view model shortened it per slot, lineClamp is only the safety net. */
function Identity({ tree, nameSize }: { tree: RankingCardTree; nameSize: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <div style={{ display: 'block', fontFamily: SERIF, fontSize: nameSize, lineHeight: 1.1, letterSpacing: -0.01 * nameSize, lineClamp: 2 }}>
        {tree.name}
      </div>
    </div>
  )
}

// Podium trees are always rated, so rank is set
function Place({ rank, size }: { rank: number; size: number }) {
  return <div style={{ fontSize: size, fontWeight: 500, color: COLORS.goldInk, marginBottom: 4 }}>{`Platz ${rank}`}</div>
}

/** Ring and type sizes per layout – fewer trees get more room instead of an empty sheet. */
const SIZES: Record<
  RankingCardLayout,
  {
    winnerRing: number
    winnerName: number
    winnerPlace: number
    runnerRing: number
    runnerName: number
    /** Runner-up text below the top of its ring */
    runnerTop: number
    podiumGap: number
    rowHeight: number
  }
> = {
  stacked: { winnerRing: 240, winnerName: 60, winnerPlace: 28, runnerRing: 168, runnerName: 44, runnerTop: 0, podiumGap: 36, rowHeight: 0 },
  roomy: { winnerRing: 280, winnerName: 60, winnerPlace: 28, runnerRing: 164, runnerName: 36, runnerTop: 28, podiumGap: 56, rowHeight: 80 },
  compact: { winnerRing: 200, winnerName: 50, winnerPlace: 26, runnerRing: 148, runnerName: 30, runnerTop: 12, podiumGap: 36, rowHeight: 64 },
}

function Podium({ card }: { card: RankingCard }) {
  const [winner, ...runnersUp] = card.podium
  const s = SIZES[card.layout]
  const stacked = card.layout === 'stacked'
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {card.heading && (
        <div style={{ display: 'flex', fontSize: 26, fontWeight: 500, color: COLORS.goldInk, marginBottom: 20 }}>{card.heading}</div>
      )}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <ScoreRing tree={winner} size={s.winnerRing} card={card} />
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 36, flex: 1, minWidth: 0 }}>
          <Place rank={winner.rank!} size={s.winnerPlace} />
          <Identity tree={winner} nameSize={s.winnerName} />
        </div>
      </div>

      {runnersUp.length > 0 && (
        <div style={{ display: 'flex', flexDirection: stacked ? 'column' : 'row', marginTop: s.podiumGap }}>
          {runnersUp.map((tree, i) => (
            <div
              key={tree.treeId}
              style={
                stacked
                  ? // One below the other, like the winner: the image has room for it
                    { display: 'flex', alignItems: 'center', marginTop: i === 0 ? 0 : 20 }
                  : { display: 'flex', alignItems: 'flex-start', width: '50%', paddingRight: 24 }
              }
            >
              <ScoreRing tree={tree} size={s.runnerRing} card={card} />
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginLeft: stacked ? 32 : 20,
                  paddingTop: s.runnerTop,
                  flex: 1,
                  minWidth: 0,
                }}
              >
                <Place rank={tree.rank!} size={stacked ? 24 : 22} />
                <Identity tree={tree} nameSize={s.runnerName} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Height of an image-1 row when a podium with runners-up shares the sheet with one row more than usual */
const TIGHT_ROW_HEIGHT = 56

/**
 * Two rated trees leave a third podium place to the rows: eight rows below winner and runner-up.
 * They get the height of seven, otherwise a two-line title runs into the date.
 */
export function rowHeight(card: RankingCard): number {
  const tight = card.kind === 'podium' && card.podium.length >= 2 && card.rest.length > PODIUM_ROWS
  return tight ? TIGHT_ROW_HEIGHT : SIZES[card.layout].rowHeight
}

function Rows({ card }: { card: RankingCard }) {
  const height = rowHeight(card)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 44, borderTop: `1px solid ${COLORS.border}` }}>
      {card.rest.map((tree) => (
        <div key={tree.treeId} style={{ display: 'flex', alignItems: 'center', height, borderBottom: `1px solid ${COLORS.border}` }}>
          <div style={{ width: 52, fontSize: 24, color: COLORS.mutedForeground }}>{tree.rank === null ? '' : String(tree.rank)}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', flex: 1, minWidth: 0, overflow: 'hidden' }}>
            <div style={{ fontFamily: SERIF, fontSize: 29, whiteSpace: 'nowrap' }}>{tree.name}</div>
          </div>
          <div style={{ fontFamily: SERIF, fontSize: 32, marginLeft: 24 }}>{tree.score}</div>
        </div>
      ))}
    </div>
  )
}

/** Special awards as short lines: title in the accent colour, tree name(s) in the serif */
function Awards({ card }: { card: RankingCard }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28 }}>
      {card.awards.map((award) => (
        <div key={award.title} style={{ display: 'flex', alignItems: 'baseline', marginTop: 8 }}>
          <div style={{ display: 'flex', width: 300, flexShrink: 0, fontSize: 24, fontWeight: 500, color: COLORS.goldInk, whiteSpace: 'nowrap' }}>
            {award.title}
          </div>
          <div style={{ display: 'flex', flex: 1, minWidth: 0, overflow: 'hidden', fontFamily: SERIF, fontSize: 30, whiteSpace: 'nowrap' }}>
            {award.names}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Follow-up images carry a smaller title – the ranking is what they are about */
const FOLLOW_TITLE_SCALE = 0.7

/** Height of the round logo in the header row */
const LOGO_HEIGHT = 64

function Card({ card, logo }: { card: RankingCard; logo: string | null }) {
  const follow = card.kind === 'rows'
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        width: '100%',
        height: '100%',
        padding: '72px 80px 64px',
        backgroundColor: COLORS.background,
        color: COLORS.foreground,
        fontFamily: SANS,
        overflow: 'hidden',
      }}
    >
      {/* Faint fir, cropped at the top right like <CornerTree> – left out when the round's logo sits there */}
      {!logo && (
        <img src={CORNER_TREE_URI} width={420} height={420} alt="" style={{ position: 'absolute', top: -90, right: -110, opacity: 0.08 }} />
      )}

      {/* Header row above the title: brand on the left, the round's own logo (PNG data URL) on the right.
          The logo is taller than the row but pulled out by negative margins, so it takes no height away
          from a full sheet of ten trees. Without a logo the row is exactly the one it always was. */}
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 24, fontWeight: 500, color: COLORS.accent }}>
        <img src={MARK_URI} width={40} height={40} alt="" style={{ marginRight: 12 }} />
        Christbaumloben
        {logo && (
          <img
            src={logo}
            height={LOGO_HEIGHT}
            alt=""
            style={{ height: LOGO_HEIGHT, maxWidth: 300, objectFit: 'contain', objectPosition: 'right', margin: `-${(LOGO_HEIGHT - 40) / 2}px 0 -${(LOGO_HEIGHT - 40) / 2}px auto` }}
          />
        )}
      </div>
      <div
        style={{
          display: 'block',
          fontFamily: SERIF,
          fontSize: Math.round((card.title.length > 30 ? 60 : 72) * (follow ? FOLLOW_TITLE_SCALE : 1)),
          lineHeight: 1.08,
          letterSpacing: -1.5,
          marginTop: 28,
          // Clear of the corner tree
          maxWidth: 800,
          lineClamp: 2,
          // Never squeezed: on a full first image (stacked podium + awards) the gaps give way, not the title
          flexShrink: 0,
        }}
      >
        {card.title}
      </div>
      <div style={{ display: 'flex', flexShrink: 0, fontSize: 26, color: COLORS.mutedForeground, marginTop: 14 }}>
        {follow ? card.rangeLabel : card.date}
      </div>

      {/* Like a filled-in sheet: the ranking follows the title, spare room collects above the footer.
          The top gap gives way first when ten trees need the whole page. */}
      <div style={{ display: 'flex', flexShrink: 1, flexBasis: 64, minHeight: 16 }} />
      <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        {follow ? null : card.podium.length === 0 ? (
          <div style={{ display: 'flex', paddingLeft: 20, borderLeft: `3px solid ${COLORS.accent}`, fontSize: 32, color: COLORS.mutedForeground }}>
            Keine Bewertungen abgegeben.
          </div>
        ) : (
          <Podium card={card} />
        )}
        {card.rest.length > 0 && <Rows card={card} />}
        {card.awards.length > 0 && <Awards card={card} />}
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 24 }} />

      <Muted text={card.footer} fontSize={22} />
    </div>
  )
}

/** The final ranking as a 4:5 PNG to share (Instagram/WhatsApp friendly). */
/** `logo`: the round's logo as a PNG data URL, or null/absent for none. */
export async function rankingImage(
  card: RankingCard,
  headers: Record<string, string>,
  logo: string | null = null,
): Promise<ImageResponse> {
  return new ImageResponse(<Card card={card} logo={logo} />, { ...RANKING_IMAGE_SIZE, headers, fonts: await imageFonts() })
}

/** The bundled fonts in the form ImageResponse takes them. */
export async function imageFonts() {
  const [serif, sans, sansMedium] = await loadFonts()
  return [
    { name: SERIF, data: serif, weight: 500 as const, style: 'normal' as const },
    { name: SANS, data: sans, weight: 400 as const, style: 'normal' as const },
    { name: SANS, data: sansMedium, weight: 500 as const, style: 'normal' as const },
  ]
}
