'use client'

import { useActionState, useState } from 'react'
import { deleteRoundAction } from '@/app/runde/[code]/admin/actions'
import { describedBy, FieldError, FormMessage } from '@/components/field-error'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function DeleteRound({ code }: { code: string }) {
  const [state, action, pending] = useActionState(keepInput(deleteRoundAction.bind(null, code)), undefined)
  const [typed, setTyped] = useState('')
  const matches = typed.trim().toUpperCase() === code

  return (
    <section aria-labelledby="delete-heading" className="border-t border-border pt-6">
      <h2 id="delete-heading" className="font-display text-xl font-medium">
        Runde löschen
      </h2>
      <p className="mt-1 max-w-[46ch] text-sm text-muted-foreground">
        Bäume, Gäste und alle Bewertungen werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.
      </p>
      {/* Label above; field and button side by side from sm up, stacked on the phone */}
      <form action={action} noValidate className="mt-4 grid grid-cols-1 gap-2">
        <Label htmlFor="delete-confirm" className="text-sm font-normal text-muted-foreground">
          Zur Bestätigung den Code <span className="font-mono text-foreground">{code}</span> eingeben
        </Label>
        <div className="grid grid-cols-1 gap-3 sm:flex sm:items-start">
          <div className="sm:w-48">
            <Input
              id="delete-confirm"
              name="confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={6}
              aria-invalid={!!state?.fieldErrors?.confirm}
              aria-describedby={describedBy('delete-confirm', state?.fieldErrors?.confirm)}
              className="h-12 font-mono tracking-[0.3em] uppercase"
            />
            <FieldError fieldId="delete-confirm" errors={state?.fieldErrors?.confirm} />
          </div>
          <Button type="submit" variant="destructive" size="lg" className="h-12" disabled={!matches || pending}>
            Endgültig löschen
          </Button>
        </div>
        <FormMessage message={state?.message} />
      </form>
    </section>
  )
}
