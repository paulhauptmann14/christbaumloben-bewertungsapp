'use client'

import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Longest wait for photos before printing without them. Storage stalls for 20 to 40 seconds now and then. */
const MAX_WAIT_MS = 45_000

/** Resolves once the image is there, or failed */
const settled = (img: HTMLImageElement) =>
  new Promise<void>((resolve) => {
    img.addEventListener('load', () => resolve(), { once: true })
    img.addEventListener('error', () => resolve(), { once: true })
  })

/**
 * "Drucken" is also the way to a PDF. Opens the browser's print dialog – where "Als PDF sichern" is one of the
 * printers. Images still loading are waited for: they would be missing on paper.
 */
export function PrintButton() {
  const [waiting, setWaiting] = useState(false)

  async function print() {
    const loading = [...document.images].filter((img) => !img.complete)
    if (loading.length > 0) {
      setWaiting(true)
      await Promise.race([Promise.all(loading.map(settled)), new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))])
      setWaiting(false)
    }
    window.print()
  }

  return (
    <Button type="button" size="lg" className="h-12 gap-2 print:hidden" disabled={waiting} onClick={print}>
      <Printer className="size-4" aria-hidden />
      {waiting ? 'Fotos werden geladen …' : 'Drucken / Als PDF sichern'}
    </Button>
  )
}
