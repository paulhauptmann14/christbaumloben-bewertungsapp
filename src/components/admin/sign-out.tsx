'use client'

import { useActionState } from 'react'
import { signOutAction } from '@/app/runde/[code]/admin/actions'
import { ConfirmSubmit } from '@/components/admin/confirm-submit'
import { FormMessage } from '@/components/field-error'
import { keepInput } from '@/components/keep-input'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Ends the admin sign-in on this device, for hosts who entered the PIN on somebody else's. */
export function SignOut({ code }: { code: string }) {
  const [state, action, pending] = useActionState(keepInput(signOutAction.bind(null, code)), undefined)

  return (
    <section aria-labelledby="sign-out-heading" className="border-t border-border pt-6">
      <h2 id="sign-out-heading" className="font-display text-xl font-medium">
        Abmelden
      </h2>
      <p className="mt-1 max-w-[46ch] text-sm text-muted-foreground">
        Hast du deine PIN auf einem fremden Gerät eingegeben? Dann melde dich dort wieder ab. Die Runde läuft weiter.
      </p>
      <div className="mt-4 grid sm:flex">
        <ConfirmSubmit
          action={action}
          trigger="Von diesem Gerät abmelden"
          triggerClassName={cn(buttonVariants({ size: 'lg', variant: 'secondary' }), 'h-12')}
          title="Von diesem Gerät abmelden?"
          description={`In die Verwaltung kommst du danach nur mit dem Code ${code} und deiner PIN. Die PIN lässt sich nicht zurücksetzen.`}
          confirmLabel="Abmelden"
          disabled={pending}
        />
      </div>
      <FormMessage message={state?.message} />
    </section>
  )
}
