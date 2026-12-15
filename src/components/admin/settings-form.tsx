'use client'

import { useActionState } from 'react'
import { updateSettingsAction } from '@/app/tasting/[code]/admin/actions'
import { RequiredLegend } from '@/components/required-mark'
import { TastingDetailsFields } from '@/components/tasting-details-fields'
import { Button } from '@/components/ui/button'

export function SettingsForm({
  code,
  name,
  description,
}: {
  code: string
  name: string
  description: string | null
}) {
  const [state, action, pending] = useActionState(updateSettingsAction.bind(null, code), undefined)

  return (
    <div className="grid gap-8">
      <form action={action} noValidate className="grid gap-5">
        <RequiredLegend className="-mb-1 text-sm text-muted-foreground" />
        <TastingDetailsFields
          idPrefix="settings-"
          defaultName={state?.values?.name ?? name}
          defaultDescription={state?.values?.description ?? description ?? ''}
          errors={state?.fieldErrors ?? {}}
        />
        <div className="flex items-center gap-4">
          <Button type="submit" size="lg" variant="outline" className="h-12" disabled={pending}>
            Speichern
          </Button>
          {/* Always rendered and emptied while saving, so a screen reader announces every save – also the second */}
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {!pending && state?.ok ? state.message : ''}
          </p>
        </div>
      </form>
    </div>
  )
}
