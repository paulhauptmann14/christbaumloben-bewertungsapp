'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Download, Share } from 'lucide-react'
import { textLink, textLinkFocus } from '@/components/styles'
import { Button } from '@/components/ui/button'
import { rankingImageUrl } from '@/lib/runde/ranking-card'
import { cn } from '@/lib/utils'
import { canShareFiles, download, isAbort, loadFile } from '@/components/share-file'

const ERROR_TEXT = 'Das Bild ging nicht. Versuch es noch einmal.'

const imageLink = cn(textLink, textLinkFocus, 'shrink-0 justify-center lg:justify-start lg:px-4')

const subscribeNever = () => () => {}

/**
 * Main action on the finished results page: shares the ranking as PNGs via the share sheet
 * (phones), otherwise downloads them (laptops). With one image, "Bild öffnen" is the plain path to
 * just look at it; several images get their links from <ResultImageLinks> outside the bar.
 */
export function ShareResultsImage({ code, title, imageCount }: { code: string; title: string; imageCount: number }) {
  const many = imageCount > 1
  const share = useSyncExternalStore(subscribeNever, canShareFiles, () => true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  // Loaded before the tap: share() needs a fresh tap, and rendering the image on demand
  // (slow on a Raspberry Pi) would use it up – Safari then refuses the share sheet.
  // Only where the share sheet takes files – a download works without a fresh tap.
  const fileRef = useRef<Promise<File[]> | null>(null)

  const prepare = useCallback(() => {
    const files = Promise.all(Array.from({ length: imageCount }, (_, i) => loadFile(rankingImageUrl(code, i + 1))))
    // A failed preload is retried on the tap
    files.catch(() => {
      if (fileRef.current === files) fileRef.current = null
    })
    fileRef.current = files
  }, [code, imageCount])

  useEffect(() => {
    if (!canShareFiles()) return
    prepare()
    // Trees can still be edited after the end – check for a fresh image whenever the page comes back
    // (cheap: an unchanged ranking is answered with 304 from the browser's copy)
    const onVisible = () => {
      if (document.visibilityState === 'visible') prepare()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [prepare])

  async function handleClick() {
    if (pending) return
    if (!fileRef.current) prepare()
    setPending(true)
    setError(false)
    try {
      const files = await fileRef.current!
      if (navigator.canShare?.({ files })) {
        try {
          await navigator.share({ files, title })
          return
        } catch (shareError) {
          if (isAbort(shareError)) return
          // e.g. NotAllowedError when the tap is too long ago – the download still gets the image out
        }
      }
      files.forEach(download)
    } catch {
      setError(true)
    } finally {
      setPending(false)
      // The next tap shares the current state, not this one
      if (canShareFiles()) prepare()
      else fileRef.current = null
    }
  }

  return (
    <div className="flex flex-col lg:flex-row lg:items-center">
      {/* Always rendered, so screen readers announce the error when it appears */}
      <p aria-live="polite" className="text-sm lg:order-last lg:ml-4">
        {error && <span className="mb-2 block border-l-2 border-fir pl-3 lg:mb-0">{ERROR_TEXT}</span>}
      </p>
      {/* One row on phones, so the bar stays low enough not to cover the footer links – that's why
          several images keep their links outside the bar */}
      <div className="flex items-center gap-4 lg:gap-0">
        <Button
          type="button"
          size="lg"
          className="h-14 min-w-0 flex-1 gap-2 text-base aria-disabled:opacity-50 lg:flex-none lg:px-8"
          // Not `disabled`: that would drop the keyboard focus while the image loads
          aria-disabled={pending}
          onClick={handleClick}
        >
          {share ? <Share className="size-5" aria-hidden /> : <Download className="size-5" aria-hidden />}
          {pending
            ? many ? 'Bilder werden erstellt …' : 'Bild wird erstellt …'
            : share
              ? many ? 'Ergebnis als Bilder teilen' : 'Ergebnis als Bild teilen'
              : many ? 'Bilder herunterladen' : 'Bild herunterladen'}
        </Button>
        {!many && (
          <a href={rankingImageUrl(code, 1)} target="_blank" rel="noopener" className={imageLink}>
            Bild öffnen
          </a>
        )}
      </div>
    </div>
  )
}
