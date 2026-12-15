'use client'

import { useEffect, useRef, useState } from 'react'
import { confirmPhotoAction, createPhotoUploadAction, removePhotoAction } from '@/app/runde/[code]/admin/actions'
import { TreePhoto } from '@/components/tree-photo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { downscale, PhotoReadError } from '@/lib/photo/downscale'

/** What the form does with the photo when it is saved. */
export type PhotoChoice =
  | { kind: 'keep' }
  | { kind: 'new'; blob: Blob; previewUrl: string }
  | { kind: 'remove' }

export const KEEP_PHOTO: PhotoChoice = { kind: 'keep' }

const UPLOAD_FAILED = 'Das Foto konnte nicht hochgeladen werden. Versuch es noch einmal.'

/**
 * Runs the photo part of saving a tree (the tree itself exists by now): signed URL from the server, the
 * browser PUTs the JPEG straight to Storage (no Supabase client, no key), then the server confirms it.
 * Resolves to an error text, or null when everything worked (or nothing was to do).
 */
export async function submitPhotoChoice(code: string, treeId: string, choice: PhotoChoice): Promise<string | null> {
  if (choice.kind === 'keep') return null
  if (choice.kind === 'remove') return (await removePhotoAction(code, treeId))?.message ?? null

  const upload = await createPhotoUploadAction(code, treeId)
  if (!upload.ok) return upload.message
  const put = await fetch(upload.signedUrl, {
    method: 'PUT',
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600' },
    body: choice.blob,
  }).catch(() => null)
  if (!put?.ok) return UPLOAD_FAILED
  return (await confirmPhotoAction(code, treeId, upload.path))?.message ?? null
}

/**
 * File field for a tree's photo. Choosing a file downscales it right away (so a bad file is reported before
 * saving); the upload happens when the form is saved, via submitPhotoChoice. The input has no `name`:
 * the photo never travels inside the form's own request.
 */
export function TreePhotoInput({
  id,
  currentUrl,
  choice,
  onChange,
  onReadingChange,
  error,
}: {
  id: string
  /** The tree's photo today (edit form) */
  currentUrl?: string | null
  choice: PhotoChoice
  onChange: (choice: PhotoChoice) => void
  onReadingChange?: (reading: boolean) => void
  /** Upload problem after saving, shown with the field */
  error?: string | null
}) {
  const [readError, setReadError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // The preview's object URL is released when the choice changes (replaced, discarded, saved) or the field goes away
  useEffect(() => {
    if (choice.kind !== 'new') return
    const { previewUrl } = choice
    return () => URL.revokeObjectURL(previewUrl)
  }, [choice])

  async function onFile(file: File | undefined) {
    if (!file) return
    setReadError(null)
    setReading(true)
    onReadingChange?.(true)
    try {
      const blob = await downscale(file)
      onChange({ kind: 'new', blob, previewUrl: URL.createObjectURL(blob) })
    } catch (e) {
      setReadError(e instanceof PhotoReadError ? e.message : 'Foto konnte nicht gelesen werden.')
    } finally {
      setReading(false)
      onReadingChange?.(false)
      // Choosing the same file again must fire a change event again
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const shown = choice.kind === 'new' ? choice.previewUrl : choice.kind === 'keep' ? currentUrl : null
  const message = readError ?? error ?? null

  return (
    <div>
      <Label htmlFor={id}>Foto</Label>
      <Input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        onChange={(e) => void onFile(e.target.files?.[0])}
        aria-describedby={`${id}-status`}
        className="mt-2 h-12 py-2.5 file:h-7"
      />
      <div id={`${id}-status`} aria-live="polite" className="mt-1.5 text-sm">
        {reading && <p className="text-muted-foreground">Foto wird verkleinert …</p>}
        {message && <p className="text-destructive">{message}</p>}
        {choice.kind === 'remove' && <p className="text-muted-foreground">Das Foto wird beim Speichern entfernt.</p>}
      </div>
      {shown && <TreePhoto url={shown} alt="Vorschau des Baumfotos" variant="wide" className="mt-2 max-w-xs" />}
      <div className="mt-2 flex gap-4">
        {choice.kind === 'new' && (
          <Button type="button" variant="ghost" size="lg" className="h-12" onClick={() => onChange(KEEP_PHOTO)}>
            Auswahl verwerfen
          </Button>
        )}
        {choice.kind === 'keep' && currentUrl && (
          <Button type="button" variant="ghost" size="lg" className="h-12" onClick={() => onChange({ kind: 'remove' })}>
            Foto entfernen
          </Button>
        )}
        {choice.kind === 'remove' && (
          <Button type="button" variant="ghost" size="lg" className="h-12" onClick={() => onChange(KEEP_PHOTO)}>
            Foto behalten
          </Button>
        )}
      </div>
    </div>
  )
}
