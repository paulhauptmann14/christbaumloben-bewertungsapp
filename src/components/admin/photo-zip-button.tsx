'use client'

import { useState } from 'react'
import { Images } from 'lucide-react'
import type { ZipPhoto } from '@/components/admin/photo-zip'
import { download } from '@/components/share-file'
import { textLink, textLinkFocus } from '@/components/styles'
import { cn } from '@/lib/utils'

/** Downloads all photos of the round as one ZIP, packed in the browser. */
export function PhotoZipButton({
  photos,
  total,
  filename,
}: {
  photos: ZipPhoto[]
  /** Photos in the round – more than `photos` when a URL could not be signed */
  total: number
  filename: string
}) {
  const [done, setDone] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const loading = done !== null

  async function handleClick() {
    if (loading) return
    // Never an archive that silently lacks a photo
    if (photos.length < total) return setFailed(true)
    setFailed(false)
    setDone(0)
    try {
      const { zipPhotos } = await import('@/components/admin/photo-zip')
      download(new File([await zipPhotos(photos, setDone)], filename, { type: 'application/zip' }))
    } catch {
      setFailed(true)
    } finally {
      setDone(null)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        // Not `disabled`: that would drop the keyboard focus while the photos load
        aria-disabled={loading}
        className={cn(textLink, textLinkFocus, 'gap-2 aria-disabled:opacity-50')}
      >
        <Images className="size-4" aria-hidden />
        {loading ? `Lädt Foto ${Math.min(done + 1, photos.length)} von ${photos.length} …` : 'Alle Fotos'}
      </button>
      <p aria-live="polite" className="text-sm text-destructive">
        {failed && 'Die Fotos ließen sich nicht laden. Lad die Seite neu und versuch es noch einmal.'}
      </p>
    </>
  )
}
