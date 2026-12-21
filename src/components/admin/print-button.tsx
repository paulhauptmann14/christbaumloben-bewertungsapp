'use client'

import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** "Drucken" is also the way to a PDF. Opens the browser's print dialog – where "Als PDF sichern" is one of the printers. */
export function PrintButton() {
  return (
    <Button type="button" size="lg" className="h-12 gap-2 print:hidden" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />
      Drucken / Als PDF sichern
    </Button>
  )
}
