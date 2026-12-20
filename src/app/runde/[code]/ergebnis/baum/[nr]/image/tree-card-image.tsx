/* eslint-disable @next/next/no-img-element -- ImageResponse renders plain <img> */
import { ImageResponse } from 'next/og'
import type { TreeCard } from '@/lib/runde/tree-card'
import {
  COLORS,
  CORNER_TREE_URI,
  imageFonts,
  MARK_URI,
  RANKING_IMAGE_SIZE,
  ringUri,
  SANS,
  scoreFontSize,
  SERIF,
} from '../../../image/ranking-image'

const LOGO_HEIGHT = 64
const PHOTO = { width: 920, height: 500 } as const

/** Ring with the score – the same ring as in the app and on the ranking image. */
function ScoreRing({ card, size }: { card: TreeCard; size: number }) {
  return (
    <div style={{ display: 'flex', position: 'relative', width: size, height: size, flexShrink: 0, alignItems: 'center', justifyContent: 'center', marginLeft: -Math.round(size * 0.08) }}>
      <img src={ringUri(card.position)} width={size} height={size} alt="" style={{ position: 'absolute', top: 0, left: 0 }} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontFamily: SERIF, fontSize: scoreFontSize(card.maxScore, size), lineHeight: 1 }}>{card.score}</div>
        <div style={{ fontSize: Math.max(18, Math.round(size * 0.1)), color: COLORS.mutedForeground, marginTop: Math.round(size * 0.035) }}>
          {card.scoreLabel}
        </div>
      </div>
    </div>
  )
}

function Card({ card, logo, photo }: { card: TreeCard; logo: string | null; photo: string | null }) {
  // Without a photo the tree itself gets the room
  const ring = photo ? 200 : 260
  const nameSize = photo ? 56 : 64
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        width: '100%',
        height: '100%',
        padding: '64px 80px 60px',
        backgroundColor: COLORS.background,
        color: COLORS.foreground,
        fontFamily: SANS,
        overflow: 'hidden',
      }}
    >
      {!logo && !photo && (
        <img src={CORNER_TREE_URI} width={420} height={420} alt="" style={{ position: 'absolute', top: -90, right: -110, opacity: 0.08 }} />
      )}
      {/* Header row like the ranking image: brand left, the round's logo right */}
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 24, fontWeight: 500, color: COLORS.accent, flexShrink: 0 }}>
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
      <div style={{ display: 'block', fontFamily: SERIF, fontSize: 40, lineHeight: 1.15, marginTop: 20, maxWidth: 820, lineClamp: 1, flexShrink: 0 }}>
        {card.title}
      </div>

      {photo ? (
        <img
          src={photo}
          width={PHOTO.width}
          height={PHOTO.height}
          alt=""
          style={{ width: PHOTO.width, height: PHOTO.height, objectFit: 'cover', borderRadius: 24, marginTop: 32, flexShrink: 0 }}
        />
      ) : (
        // Without a photo the tree sits in the middle of the sheet
        <div style={{ display: 'flex', flex: 1, minHeight: 24 }} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', marginTop: 36, flexShrink: 0 }}>
        <ScoreRing card={card} size={ring} />
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 32, flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', fontSize: 26, fontWeight: 500, color: COLORS.goldInk, marginBottom: 6 }}>
            {card.place ? `${card.label} · ${card.place}` : card.label}
          </div>
          <div style={{ display: 'block', fontFamily: SERIF, fontSize: nameSize, lineHeight: 1.08, letterSpacing: -0.01 * nameSize, lineClamp: 2 }}>
            {card.name}
          </div>
          <div style={{ display: 'flex', fontSize: 22, color: COLORS.mutedForeground, marginTop: 10 }}>{card.ratings}</div>
        </div>
      </div>

      {card.awards.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 24, flexShrink: 0 }}>
          {card.awards.map((award) => (
            <div
              key={award}
              style={{ display: 'flex', fontSize: 24, fontWeight: 500, color: COLORS.goldInk, border: `2px solid ${COLORS.gold}`, borderRadius: 999, padding: '6px 18px', marginRight: 12, marginTop: 8 }}
            >
              {award}
            </div>
          ))}
        </div>
      )}

      {card.praise.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28, paddingLeft: 24, borderLeft: `3px solid ${COLORS.accent}`, flexShrink: 0 }}>
          {card.praise.map((text, i) => (
            <div key={i} style={{ display: 'block', fontFamily: SERIF, fontSize: 32, lineHeight: 1.25, marginTop: i === 0 ? 0 : 12, lineClamp: 2 }}>
              {`\u201e${text}\u201c`}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 16 }} />
      <div style={{ display: 'flex', fontSize: 22, color: COLORS.mutedForeground, flexShrink: 0 }}>{`Steckbrief · ${card.date}`}</div>
    </div>
  )
}

/** A tree's Steckbrief as a 4:5 PNG to share. `logo` / `photo`: data URLs, or null for none. */
export async function treeCardImage(card: TreeCard, logo: string | null, photo: string | null): Promise<ImageResponse> {
  return new ImageResponse(<Card card={card} logo={logo} photo={photo} />, { ...RANKING_IMAGE_SIZE, fonts: await imageFonts() })
}
