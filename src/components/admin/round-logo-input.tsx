'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { clearLogoAction, confirmLogoAction, createLogoUploadAction } from '@/app/runde/[code]/admin/actions'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { downscale } from '@/lib/photo/downscale'

const LOGO_EDGE = 512
const READ_FAILED = 'Logo konnte nicht gelesen werden. Versuch es mit einem anderen Bild (PNG oder JPEG).'
const REMOVE_FAILED = 'Das Logo konnte nicht entfernt werden. Versuch es noch einmal.'
const UPLOAD_FAILED = 'Das Logo konnte nicht hochgeladen werden. Versuch es noch einmal.'

/**
 * Optional logo of the round (Verwaltung › Allgemein). Works at once, in every status: the browser shrinks
 * the file (long edge 512 px, PNG so transparency survives, metadata gone), PUTs it straight to Storage with
 * a signed URL, and the server confirms the path. The input has no `name`: the file never travels inside a form.
 */
export function RoundLogoInput({ code, currentUrl }: { code: string; currentUrl: string | null }) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  // What was just done here wins over the (possibly not yet refreshed) URL from the page
  const [override, setOverride] = useState<{ url: string | null } | null>(null)
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const shown = override ? override.url : currentUrl

  // Release a preview's object URL once it is replaced or the field goes away
  useEffect(() => {
    const url = override?.url
    if (!url?.startsWith('blob:')) return
    return () => URL.revokeObjectURL(url)
  }, [override])

  async function onFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy('upload')
    try {
      let blob: Blob
      try {
        blob = await downscale(file, LOGO_EDGE, 0.9, 'image/png')
      } catch {
        setError(READ_FAILED)
        return
      }
      const upload = await createLogoUploadAction(code)
      if (!upload.ok) {
        setError(UPLOAD_FAILED)
        return
      }
      const put = await fetch(upload.signedUrl, {
        method: 'PUT',
        headers: { 'content-type': 'image/png', 'cache-control': 'max-age=3600' },
        body: blob,
      }).catch(() => null)
      if (!put?.ok) {
        setError(UPLOAD_FAILED)
        return
      }
      const confirmed = await confirmLogoAction(code, upload.path)
      if (confirmed?.message) {
        setError(UPLOAD_FAILED)
        return
      }
      setOverride({ url: URL.createObjectURL(blob) })
    } catch {
      // The request itself failed: no network
      setError(UPLOAD_FAILED)
    } finally {
      setBusy(null)
      // Choosing the same file again must fire a change event again
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function onRemove() {
    setError(null)
    setBusy('remove')
    try {
      const result = await clearLogoAction(code)
      if (result?.message) setError(REMOVE_FAILED)
      else setOverride({ url: null })
    } catch {
      setError(REMOVE_FAILED)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <Label htmlFor={id}>Logo (optional)</Label>
      {/* The buttons are the visible controls; the input stays for assistive tech and tests. A plain input:
          the shared <Input> adds w-full, which beats sr-only's 1 px and makes the page scroll sideways */}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        tabIndex={-1}
        onChange={(e) => void onFile(e.target.files?.[0])}
        aria-describedby={`${id}-status`}
        className="sr-only"
      />
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element -- signed private URL or local preview
        <img
          src={shown}
          alt="Vorschau des Logos"
          width={256}
          height={128}
          className="mt-2 h-24 w-48 rounded-lg border border-border bg-secondary object-contain p-2"
        />
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-12"
          disabled={busy !== null}
          onClick={() => inputRef.current?.click()}
        >
          {shown ? 'Ändern' : 'Logo auswählen'}
        </Button>
        {shown && (
          <Button type="button" variant="ghost" size="lg" className="h-12" disabled={busy !== null} onClick={() => void onRemove()}>
            Entfernen
          </Button>
        )}
      </div>
      <div id={`${id}-status`} aria-live="polite" className="mt-1.5 text-sm">
        {busy === 'upload' && <p className="text-muted-foreground">Logo wird hochgeladen …</p>}
        {error && <p className="text-destructive">{error}</p>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Erscheint über dem Rundennamen und auf dem Bild zum Teilen.</p>
    </div>
  )
}
