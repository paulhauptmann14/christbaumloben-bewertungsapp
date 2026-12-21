'use client'

import { useActionState, useId } from 'react'
import { setLiveResultsAction } from '@/app/runde/[code]/admin/actions'
import { keepInput } from '@/components/keep-input'
import { cn } from '@/lib/utils'

type SwitchState = { checked: boolean; message?: string }

/**
 * "Live-Ergebnisse für Gäste" (Verwaltung › Allgemein): a switch that saves at once, in every status.
 * The shown state follows what the server accepted – on failure it stays and the message appears.
 */
export function LiveResultsSwitch({ code, enabled }: { code: string; enabled: boolean }) {
  const labelId = useId()
  const hintId = useId()
  const [state, formAction, pending] = useActionState(
    async (prev: SwitchState, fd: FormData): Promise<SwitchState> => {
      const result = await keepInput(setLiveResultsAction.bind(null, code))(undefined, fd)
      return result?.ok
        ? { checked: fd.get('enabled') === 'true', message: result.message }
        : { checked: prev.checked, message: result?.message }
    },
    { checked: enabled },
  )

  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="enabled" value={String(!state.checked)} />
      <div className="flex min-h-12 items-center justify-between gap-4">
        <span id={labelId} className="font-medium">
          Live-Ergebnisse für Gäste
        </span>
        <button
          type="submit"
          role="switch"
          aria-checked={state.checked}
          aria-labelledby={labelId}
          aria-describedby={hintId}
          disabled={pending}
          className={cn(
            // 48 px tap target: the button is the full row height, the track is drawn inside it
            'group relative flex h-12 w-16 shrink-0 items-center justify-center rounded-full outline-none',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            'disabled:opacity-60',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'relative h-8 w-14 rounded-full border border-border transition-colors duration-150',
              state.checked ? 'bg-fir' : 'bg-input',
            )}
          >
            <span
              className={cn(
                'absolute top-1 size-6 rounded-full bg-card shadow-sm transition-[left] duration-150 motion-reduce:transition-none',
                state.checked ? 'left-7' : 'left-1',
              )}
            />
          </span>
        </button>
      </div>
      <p id={hintId} className="text-sm text-muted-foreground">
        Aus: Gäste sehen die Rangliste erst, wenn du die Runde beendest. Du siehst sie unter Ergebnisse immer.
      </p>
      {/* Always rendered and emptied while saving, so every change is announced */}
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {!pending ? (state.message ?? '') : ''}
      </p>
    </form>
  )
}
