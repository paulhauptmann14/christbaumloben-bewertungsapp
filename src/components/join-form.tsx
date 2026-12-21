'use client'

import { useActionState, useRef } from 'react'
import { BottomBar } from '@/components/bottom-bar'
import { describedBy, FieldError, FormMessage } from '@/components/field-error'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRevealErrors } from '@/components/use-reveal-errors'
import type { FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'

export function JoinForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(keepInput(action), undefined)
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
      {/* Another browser or cleared cookies: joining again would make a second guest */}
      <p className="mt-1 text-sm text-pretty text-muted-foreground">
        Warst du schon dabei? Dann lass dir vom Organisator deinen Rückkehr-Link schicken, sonst zählst du doppelt.
      </p>
      <div className="mt-3">
        <FormMessage message={state?.message} />
      </div>
      <BottomBar>
        <Button type="submit" size="main" disabled={pending}>
          Beitreten
        </Button>
      </BottomBar>
    </form>
  )
}
