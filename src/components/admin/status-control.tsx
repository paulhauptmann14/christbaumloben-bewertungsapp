'use client'

import { useActionState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { setStatusAction } from '@/app/runde/[code]/admin/actions'
import { keepInput } from '@/components/keep-input'
import { Button, buttonVariants } from '@/components/ui/button'
import { unfinishedGuestsText } from '@/lib/runde/host-hints'
import { STATUS_LABELS, statusHint, type RoundStatus } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

// The confirm dialog (Radix AlertDialog) is only needed while the round runs. Loaded on demand,
// so the guest page – which shows this control to the host during setup – doesn't ship it.
// Still rendered on the server, so the buttons are there right away.
const ConfirmSubmit = dynamic(() => import('@/components/admin/confirm-submit').then((m) => m.ConfirmSubmit))

function StatusButton({
  action,
  to,
  label,
  variant = 'default',
  pending,
}: {
  action: (fd: FormData) => void
  to: RoundStatus
  label: string
  variant?: 'default' | 'secondary' | 'ghost'
  pending: boolean
}) {
  return (
    <form action={action}>
      <input type="hidden" name="to" value={to} />
      <Button type="submit" size="lg" variant={variant} className="h-12 w-full" disabled={pending}>
        {label}
      </Button>
    </form>
  )
}

export function StatusControl({
  code,
  status,
  openGuests = 0,
}: {
  code: string
  status: RoundStatus
  /** Guests who haven't rated every tree yet – named in the finish dialog */
  openGuests?: number
}) {
  const [state, action, pending] = useActionState(keepInput(setStatusAction.bind(null, code)), undefined)
  // Only hosts see this control: fetch the dialog in the background, so starting the round
  // doesn't wait for it
  useEffect(() => {
    void import('@/components/admin/confirm-submit')
  }, [])
  const finishDescription = [
    unfinishedGuestsText(openGuests),
    'Bewertungen werden gesperrt.',
    'Du kannst die Runde danach wieder öffnen.',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <section aria-labelledby="status-heading" className="rounded-xl bg-card p-5">
      <p id="status-heading" className="text-sm text-muted-foreground">
        Status
      </p>
      <p className="mt-1 font-display text-2xl">{STATUS_LABELS[status]}</p>
      <p className="mt-1 text-sm text-muted-foreground">{statusHint(status)}</p>
      <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
        {status === 'setup' && <StatusButton action={action} to="active" label="Runde starten" pending={pending} />}
        {status === 'active' && (
          <>
            <ConfirmSubmit
              action={action}
              hiddenFields={{ to: 'finished' }}
              trigger="Runde beenden"
              triggerClassName={cn(buttonVariants({ size: 'lg' }), 'h-12')}
              title="Runde beenden?"
              description={finishDescription}
              confirmLabel="Beenden"
              disabled={pending}
            />
            <ConfirmSubmit
              action={action}
              hiddenFields={{ to: 'setup' }}
              trigger="Zurück in Vorbereitung"
              triggerClassName={cn(buttonVariants({ size: 'lg', variant: 'ghost' }), 'h-12')}
              title="Zurück in die Vorbereitung?"
              description="Deine Gäste können so lange nicht bewerten. Bisherige Bewertungen bleiben."
              confirmLabel="Zurück in Vorbereitung"
              disabled={pending}
            />
          </>
        )}
        {status === 'finished' && (
          <StatusButton action={action} to="active" label="Wieder öffnen" variant="secondary" pending={pending} />
        )}
      </div>
      {state?.message && !state.ok && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {state.message}
        </p>
      )}
    </section>
  )
}
