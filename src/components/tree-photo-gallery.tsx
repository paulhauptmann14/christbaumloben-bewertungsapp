'use client'

import { useId, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { ConfirmSubmit } from '@/components/admin/confirm-submit'
import { PhotoStrip } from '@/components/photo-strip'
import { uploadPhoto, type PhotoUploadSteps } from '@/components/photo-upload'
import { Button, iconButtonClass } from '@/components/ui/button'
import type { ActionState } from '@/lib/action-state'
import { downscale, PhotoReadError, PHOTO_READ_MESSAGE } from '@/lib/photo/downscale'
import type { TreeGallery } from '@/lib/photo/gallery'
import { hasPhotoRoom, photoCountLabel } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

type Status = { kind: 'busy' | 'done' | 'error'; text: string } | null

/**
 * All photos of a tree with "Foto hinzufügen" and a delete button on each photo the viewer may delete.
 * Shared by the rating page (guest actions) and Verwaltung › Bäume (organizer actions): the caller passes the
 * bound steps. Adding works at once: the browser shrinks the file, uploads it and the server confirms it; the
 * action refreshes the page, which then brings the new photo. The input has no `name` and stops its input event,
 * so the rating form around it doesn't count as changed.
 */
export function TreePhotoGallery({
  treeName,
  gallery,
  canAdd,
  upload,
  remove,
  label,
  className,
}: {
  treeName: string
  gallery: TreeGallery
  /** false once the round is finished – the gallery then only shows (and deletes) */
  canAdd: boolean
  upload: PhotoUploadSteps
  remove: (photoId: string) => Promise<ActionState>
  /** Visible heading above the gallery (admin); the rating page shows the photos without one */
  label?: string
  className?: string
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<Status>(null)
  const busy = status?.kind === 'busy'
  const room = hasPhotoRoom(gallery.count)

  async function onFile(file: File | undefined) {
    if (!file) return
    try {
      setStatus({ kind: 'busy', text: 'Foto wird verkleinert …' })
      let blob: Blob
      try {
        blob = await downscale(file)
      } catch (e) {
        setStatus({ kind: 'error', text: e instanceof PhotoReadError ? e.message : PHOTO_READ_MESSAGE })
        return
      }
      setStatus({ kind: 'busy', text: 'Foto wird hochgeladen …' })
      const failed = await uploadPhoto(blob, upload)
      setStatus(failed ? { kind: 'error', text: failed } : { kind: 'done', text: 'Foto hinzugefügt.' })
    } finally {
      // Choosing the same file again must fire a change event again
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function onRemove(photoId: string) {
    setStatus({ kind: 'busy', text: 'Foto wird gelöscht …' })
    const result = await remove(photoId).catch(() => ({ message: 'Das Foto konnte nicht gelöscht werden. Versuch es noch einmal.' }))
    setStatus(result?.message ? { kind: 'error', text: result.message } : { kind: 'done', text: 'Foto gelöscht.' })
  }

  // Nothing to show and nothing to add (finished round without photos)
  if (gallery.count === 0 && !canAdd) return null

  return (
    <div className={className}>
      {label && <p className="mb-2 text-sm font-medium">{label}</p>}
      <PhotoStrip
        photos={gallery.photos}
        treeName={treeName}
        overlay={(photo, i) =>
          photo.canDelete && (
            <ConfirmSubmit
              action={() => onRemove(photo.id)}
              trigger={<Trash2 className="size-5" />}
              triggerLabel={`Foto ${i + 1} löschen`}
              triggerClassName={cn(iconButtonClass, 'rounded-full bg-background/80 backdrop-blur-sm')}
              disabled={busy}
              title="Foto löschen?"
              description="Das Foto verschwindet für alle in der Runde."
              confirmLabel="Löschen"
            />
          )
        }
      />
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1', gallery.photos.length > 0 && 'mt-2')}>
        {canAdd && room && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12"
            disabled={busy}
            aria-describedby={`${id}-status`}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="size-5" aria-hidden />
            Foto hinzufügen
          </Button>
        )}
        {gallery.count > 0 && <p className="text-sm text-muted-foreground">{photoCountLabel(gallery.count)}</p>}
      </div>
      {/* The button is the visible control; the input stays for assistive tech and tests. A plain input: the shared
          <Input> adds w-full, which beats sr-only's 1 px and makes the page scroll sideways */}
      {canAdd && room && (
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          tabIndex={-1}
          aria-label="Foto auswählen"
          aria-describedby={`${id}-status`}
          onInput={(e) => e.stopPropagation()}
          onChange={(e) => void onFile(e.target.files?.[0])}
          className="sr-only"
        />
      )}
      <div id={`${id}-status`} aria-live="polite" className="mt-1 text-sm">
        {status && <p className={status.kind === 'error' ? 'text-destructive' : 'text-muted-foreground'}>{status.text}</p>}
      </div>
    </div>
  )
}
