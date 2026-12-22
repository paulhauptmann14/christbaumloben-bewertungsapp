'use client'

import { useActionState, useRef } from 'react'
import { manageLoginAction } from '@/app/manage/actions'
import { BottomBar } from '@/components/bottom-bar'
import { describedBy, FieldError } from '@/components/field-error'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRevealErrors } from '@/components/use-reveal-errors'
import { ADMIN_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { LIMITS } from '@/lib/limits'

export function ManageLoginForm({ defaultCode }: { defaultCode?: string }) {
  const [state, action, pending] = useActionState(keepInput(manageLoginAction), undefined)
  const formRef = useRef<HTMLFormElement>(null)
  useRevealErrors(formRef, state)
  const errors = state?.fieldErrors ?? {}
  return (
    <form ref={formRef} action={action} noValidate className="grid gap-6">
      <div>
        <Label htmlFor="code">Code</Label>
        <Input
          id="code"
          name="code"
          defaultValue={state?.values?.code ?? defaultCode}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={12}
          aria-invalid={!!errors.code}
          aria-describedby={describedBy('code', errors.code)}
          className="mt-2 h-12 lg:bg-card font-mono text-lg tracking-[0.3em] uppercase"
        />
        <FieldError fieldId="code" errors={errors.code} />
      </div>
      <div>
        <Label htmlFor="pin">PIN</Label>
        <Input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={LIMITS.pin}
          autoFocus={!!defaultCode}
          aria-invalid={!!errors.pin}
          aria-describedby={describedBy('pin', errors.pin, 'pin-hint')}
          className="mt-2 h-12 lg:bg-card font-mono text-lg tracking-[0.4em]"
        />
        <FieldError fieldId="pin" errors={errors.pin} />
        <p id="pin-hint" className="mt-1.5 text-sm text-muted-foreground">
          PIN vergessen? Sie lässt sich nicht zurücksetzen. Auf dem Gerät, auf dem du die Runde erstellt hast,
          bleibst du {ADMIN_SESSION_DAYS} Tage ohne PIN angemeldet, solange du dich nicht abmeldest.
        </p>
      </div>
      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <BottomBar>
        <Button type="submit" size="main" disabled={pending}>
          Weiter
        </Button>
      </BottomBar>
    </form>
  )
}
