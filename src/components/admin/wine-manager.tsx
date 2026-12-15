'use client'

import { useActionState, useEffect, useId, useState } from 'react'
import {
  addWineAction,
  deleteWineAction,
  moveWineAction,
  updateWineAction,
} from '@/app/tasting/[code]/admin/actions'
import { RowActions } from '@/components/admin/row-actions'
import { describedBy, FieldError } from '@/components/field-error'
import { GlassRing } from '@/components/glass-ring'
import { InfoPopover } from '@/components/info-popover'
import { RequiredLegend, RequiredMark } from '@/components/required-mark'
import { marginNote } from '@/components/styles'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import type { WineLike } from '@/lib/tasting/display'
import { WINE_LOCK_HINT, WINE_REORDER_INFO } from '@/lib/tasting/rules'
import { cn } from '@/lib/utils'

type WineRowData = { id: string } & WineLike

/** Text input with label and error; every id derives from `${formId}-${name}`. */
function TextField({
  formId,
  name,
  label,
  defaultValue,
  errors,
  required,
  maxLength,
  placeholder,
  className,
}: {
  formId: string
  name: string
  label: string
  defaultValue?: string
  errors?: string[]
  required?: boolean
  maxLength: number
  placeholder?: string
  className?: string
}) {
  const id = `${formId}-${name}`
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {required && <RequiredMark />}
      </Label>
      <Input
        id={id}
        name={name}
        defaultValue={defaultValue}
        maxLength={maxLength}
        placeholder={placeholder}
        required={required}
        aria-required={required ? 'true' : undefined}
        aria-invalid={!!errors}
        aria-describedby={describedBy(id, errors)}
        className="mt-2 h-12"
      />
      <FieldError fieldId={id} errors={errors} />
    </div>
  )
}

function WineForm({
  action,
  initial,
  submitLabel,
  onDone,
}: {
  action: FormAction
  initial?: WineRowData
  submitLabel: string
  onDone?: () => void
}) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const id = useId()
  const errors = state?.fieldErrors ?? {}
  const values = state?.values

  useEffect(() => {
    if (state?.ok) onDone?.()
  }, [state, onDone])

  return (
    <form action={formAction} noValidate className="grid grid-cols-1 gap-4">
      <RequiredLegend className="text-sm text-muted-foreground" />
      <TextField
        formId={id}
        name="name"
        label="Name"
        defaultValue={values?.name ?? initial?.name}
        errors={errors.name}
        required
        maxLength={LIMITS.wineName}
      />
      <TextField
        formId={id}
        name="description"
        label="Beschreibung"
        placeholder="z. B. dicht gewachsen, Nordmanntanne"
        defaultValue={values?.description ?? initial?.description ?? ''}
        errors={errors.description}
        maxLength={LIMITS.wineDescription}
      />
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="h-12" disabled={pending}>
          {submitLabel}
        </Button>
        {onDone && (
          <Button type="button" variant="ghost" size="lg" className="h-12" onClick={onDone}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  )
}

function WineRow({
  code,
  wine,
  isFirst,
  isLast,
  locked,
}: {
  code: string
  wine: WineRowData
  isFirst: boolean
  isLast: boolean
  locked: boolean
}) {
  const [editing, setEditing] = useState(false)

  return (
    <li className="border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <GlassRing seed={wine.position} size={48}>
          <span className="font-display text-lg">{wine.position}</span>
        </GlassRing>
        <div className="min-w-40 flex-1">
          <p className="truncate font-medium">{wine.name}</p>
          {wine.description && <p className="truncate text-sm text-muted-foreground">{wine.description}</p>}
        </div>
        <RowActions
          label={`Wein #${wine.position}`}
          moveUp={moveWineAction.bind(null, code, wine.id, 'up')}
          moveDown={moveWineAction.bind(null, code, wine.id, 'down')}
          upDisabled={isFirst}
          downDisabled={isLast}
          editLabel={`Wein #${wine.position} bearbeiten`}
          editing={editing}
          onToggleEdit={() => setEditing((v) => !v)}
          remove={{
            action: deleteWineAction.bind(null, code, wine.id),
            disabled: locked,
            label: `Wein #${wine.position} löschen`,
            title: `Wein #${wine.position} löschen?`,
            description:
              'Alle Bewertungen dieses Weins werden ebenfalls gelöscht. Die folgenden Weine rücken eine Nummer nach vorn.',
            confirmLabel: 'Löschen',
          }}
        />
      </div>
      {editing && (
        <div className="mt-3 pb-2">
          <WineForm
            action={updateWineAction.bind(null, code, wine.id)}
            initial={wine}
            submitLabel="Speichern"
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </li>
  )
}

export function WineManager({
  code,
  wines,
  locked,
}: {
  code: string
  wines: WineRowData[]
  locked: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-8">
      {locked && (
        <div className="flex items-start gap-1">
          <p className={cn(marginNote, 'flex-1 self-center')}>{WINE_LOCK_HINT}</p>
          <InfoPopover label="Umsortieren oder falsch eingeschenkt?">{WINE_REORDER_INFO}</InfoPopover>
        </div>
      )}
      {wines.length === 0 ? (
        <p className="text-muted-foreground">Noch keine Weine. Füg den ersten hinzu.</p>
      ) : (
        <ol className="grid grid-cols-1 border-t border-border">
          {wines.map((wine, i) => (
            <WineRow
              key={wine.id}
              code={code}
              wine={wine}
              isFirst={i === 0}
              isLast={i === wines.length - 1}
              locked={locked}
            />
          ))}
        </ol>
      )}
      <section aria-labelledby="add-wine-heading">
        <h2 id="add-wine-heading" className="mb-4 font-display text-xl font-medium">
          Wein #{wines.length + 1} hinzufügen
        </h2>
        <WineForm action={addWineAction.bind(null, code)} submitLabel="Wein hinzufügen" />
      </section>
    </div>
  )
}
