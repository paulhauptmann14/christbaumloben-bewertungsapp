// Browser helpers to share or download a PNG made by the server (ranking image, Steckbrief).
// No 'use client': only client components import this.

const FALLBACK_NAME = 'christbaumloben-ergebnis.png'

/** Reads the file name from Content-Disposition (RFC 6266), falling back to a neutral name. */
export function fileNameFrom(header: string | null): string {
  if (!header) return FALLBACK_NAME
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i)
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim())
    } catch {
      // Malformed encoding – try the plain parameter below
    }
  }
  return header.match(/filename="?([^";]+)"?/i)?.[1].trim() || FALLBACK_NAME
}

export async function loadFile(url: string): Promise<File> {
  // Revalidates the browser's copy: the server answers 304 without rendering while the image is unchanged
  const res = await fetch(url, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`Image request failed with ${res.status}`)
  const blob = await res.blob()
  return new File([blob], fileNameFrom(res.headers.get('content-disposition')), { type: 'image/png' })
}

export function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // Several downloads at once: Chrome may first ask "Mehrere Dateien herunterladen?" and only start
  // the queued ones after the answer – the URL has to outlive that, not just the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Phones can hand a PNG to the share sheet; most laptop browsers can't. */
export function canShareFiles() {
  return Boolean(navigator.canShare?.({ files: [new File([], 'x.png', { type: 'image/png' })] }))
}
