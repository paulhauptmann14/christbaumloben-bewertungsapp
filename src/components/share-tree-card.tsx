'use client'

import { useRef, useState } from 'react'
import { Share } from 'lucide-react'
import { canShareFiles, download, isAbort, loadFile } from '@/components/share-file'
import { textLink, textLinkFocus } from '@/components/styles'
import { treeCardUrl } from '@/lib/runde/tree-card'
import { cn } from '@/lib/utils'

type State = 'idle' | 'loading' | 'ready' | 'error'

const LABELS: Record<State, string> = {
  idle: 'Steckbrief teilen',
  loading: 'Steckbrief wird erstellt …',
  ready: 'Steckbrief bereit – jetzt teilen',
  error: 'Steckbrief teilen',
}

/**
 * Shares one tree's Steckbrief (PNG) via the share sheet where it takes files, else downloads it. Not loaded
 * ahead like the ranking image (one image per tree would be many renders): when the share sheet refuses
 * because the tap is too long ago (Safari), the file is kept and the next tap shares it right away.
 */
export function ShareTreeCard({ code, position, treeName, className }: { code: string; position: number; treeName: string; className?: string }) {
  const [state, setState] = useState<State>('idle')
  const fileRef = useRef<File | null>(null)

  /** `fresh`: the file was just loaded, so a refused share sheet gets a second tap instead of a download */
  async function share(file: File, fresh: boolean): Promise<'done' | 'retry'> {
    if (canShareFiles() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: treeName })
        return 'done'
      } catch (error) {
        if (isAbort(error)) return 'done'
        // The tap was used up while the image was made – keep the file for the next tap
        if (fresh && error instanceof DOMException && error.name === 'NotAllowedError') return 'retry'
      }
    }
    download(file)
    return 'done'
  }

  async function handleClick() {
    if (state === 'loading') return
    const ready = fileRef.current
    if (ready) {
      await share(ready, false)
      fileRef.current = null
      setState('idle')
      return
    }
    setState('loading')
    try {
      const file = await loadFile(treeCardUrl(code, position))
      if ((await share(file, true)) === 'retry') {
        fileRef.current = file
        setState('ready')
      } else {
        setState('idle')
      }
    } catch {
      setState('error')
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        // Not `disabled`: that would drop the keyboard focus while the image loads
        aria-disabled={state === 'loading'}
        // Several trees on the page: the name tells the buttons apart; it starts with the visible text
        aria-label={`${LABELS[state]} – ${treeName}`}
        className={cn(textLink, textLinkFocus, 'gap-2 text-sm aria-disabled:opacity-50')}
      >
        <Share className="size-4" aria-hidden />
        {LABELS[state]}
      </button>
      {/* Always rendered, so screen readers announce the message when it appears */}
      <p aria-live="polite" className="text-sm">
        {state === 'error' && <span className="block border-l-2 border-fir pl-3">Das Bild ging nicht. Versuch es noch einmal.</span>}
      </p>
    </div>
  )
}
