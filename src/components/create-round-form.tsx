'use client'

import { useActionState, useRef } from 'react'
import { createRoundAction } from '@/app/new/actions'
import { BottomBar } from '@/components/bottom-bar'
import { describedBy, FieldError, FormMessage } from '@/components/field-error'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PresetPicker } from '@/components/preset-picker'
import { RequiredLegend, RequiredMark } from '@/components/required-mark'
import { RoundDetailsFields } from '@/components/round-details-fields'
import { useRevealErrors } from '@/components/use-reveal-errors'
import { LIMITS } from '@/lib/limits'
import { RETENTION_DAYS } from '@/lib/runde/retention'
import { DEFAULT_PRESET, type PresetKey } from '@/lib/runde/presets'

export function CreateRoundForm() {
  const [state, action, pending] = useActionState(keepInput(createRoundAction), undefined)
  const formRef = useRef<HTMLFormElement>(null)
  useRevealErrors(formRef, state)
  const errors = state?.fieldErrors ?? {}
  const preset = (state?.values?.preset ?? DEFAULT_PRESET) as PresetKey

  return (
    <form ref={formRef} action={action} noValidate className="grid gap-8">
      <RequiredLegend className="-mb-4 text-sm text-muted-foreground" />
      <RoundDetailsFields
        defaultName={state?.values?.name}
        defaultDescription={state?.values?.description}
        errors={errors}
        namePlaceholder="Christbaumloben 2026"
        fieldClassName="lg:bg-card"
      />

      <PresetPicker
        hint="Gäste vergeben pro Kriterium 1–5 Sterne. Die Kriterien kannst du danach noch anpassen."
        defaultValue={preset}
        recommended={DEFAULT_PRESET}
        collapseExplainer
        errors={errors.preset}
      />

      <div>
        <Label htmlFor="pin">
          Deine Organisator-PIN
          <RequiredMark />
        </Label>
        {/* Visible on purpose: it can't be reset, so the host should see what they typed */}
        <Input
          id="pin"
          name="pin"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={LIMITS.pin}
          required
          aria-required="true"
          aria-invalid={!!errors.pin}
          aria-describedby={describedBy('pin', errors.pin, 'pin-hint')}
          className="mt-2 h-12 lg:bg-card font-mono text-lg tracking-[0.4em]"
        />
        <p id="pin-hint" className="mt-1.5 text-sm text-muted-foreground">
          4–12 Ziffern. Damit verwaltest du die Runde später. Schreib sie dir auf – sie lässt sich nicht
          zurücksetzen.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Nach {RETENTION_DAYS} Tagen wird die Runde mit allen Bewertungen automatisch gelöscht.
        </p>
        <FieldError fieldId="pin" errors={errors.pin} />
      </div>

      <FormMessage message={state?.message} />

      <BottomBar>
        <Button type="submit" size="main" disabled={pending}>
          {pending ? 'Wird erstellt …' : 'Lob-Runde erstellen'}
        </Button>
      </BottomBar>
    </form>
  )
}
