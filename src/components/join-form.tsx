'use client'

import { useActionState, useRef } from 'react'
import { BottomBar } from '@/components/bottom-bar'
import { describedBy, FieldError } from '@/components/field-error'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRevealErrors } from '@/components/use-reveal-errors'
import type { FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'

export function JoinForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const formRef = useRef<HTMLFormElement>(null)
  useRevealErrors(formRef, state)
  return (
    <form ref={formRef} action={formAction} noValidate className="relative mt-10">
      <Label htmlFor="name" className="text-base">
        Wie heißt du?
      </Label>
      <Input
        id="name"
        name="name"
        defaultValue={state?.values?.name}
        autoComplete="given-name"
        autoFocus
        maxLength={LIMITS.guestName}
        aria-invalid={!!state?.fieldErrors?.name}
        aria-describedby={describedBy('name', state?.fieldErrors?.name)}
        className="mt-2 h-14 border-foreground/40 bg-card text-lg lg:max-w-md"
      />
      <FieldError fieldId="name" errors={state?.fieldErrors?.name} />
      <p className="mt-3 text-sm text-muted-foreground">Am Ende gibt es Statistiken – auch mit Namen.</p>
      <BottomBar>
        <Button type="submit" size="main" disabled={pending}>
          Beitreten
        </Button>
      </BottomBar>
    </form>
  )
}
