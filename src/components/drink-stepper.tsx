'use client'

import { Minus, Plus } from 'lucide-react'
import { LIMITS } from '@/lib/limits'
import { cn } from '@/lib/utils'

const button =
  'grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card outline-none transition-transform duration-100 ease-out focus-visible:ring-2 focus-visible:ring-ring active:scale-90 aria-disabled:opacity-40 aria-disabled:active:scale-100'

/**
 * Counter for the drinks so far (− / value / +). Null = not given, shown as "–" and submitted as ''.
 * "+" from null starts at 1; "−" stops at 0 and leaves null alone. The buttons stay focusable at the
 * limits (aria-disabled), so repeated taps don't drop the focus.
 */
export function DrinkStepper({
  name,
  label,
  lessLabel,
  moreLabel,
  value,
  onChange,
  max = LIMITS.drinksMax,
}: {
  name: string
  label: string
  lessLabel: string
  moreLabel: string
  value: number | null
  onChange: (value: number | null) => void
  max?: number
}) {
  const atMin = value === null || value <= 0
  const atMax = value !== null && value >= max
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3 border-b border-border py-1">
      <span className="text-[15px]">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={lessLabel}
          aria-disabled={atMin || undefined}
          onClick={() => {
            if (!atMin) onChange(value - 1)
          }}
          className={button}
        >
          <Minus aria-hidden className="size-5" />
        </button>
        <span aria-live="polite" className={cn('w-12 text-center font-mono text-xl tabular-nums', value === null && 'text-muted-foreground')}>
          {value ?? '–'}
        </span>
        <button
          type="button"
          aria-label={moreLabel}
          aria-disabled={atMax || undefined}
          onClick={() => {
            if (!atMax) onChange(value === null ? 1 : value + 1)
          }}
          className={button}
        >
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      <input type="hidden" name={name} value={value ?? ''} />
    </div>
  )
}
