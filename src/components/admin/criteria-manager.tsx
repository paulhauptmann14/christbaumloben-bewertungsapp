'use client'

import { useActionState, useEffect, useId, useState } from 'react'
import {
  addCriterionAction,
  deleteCriterionAction,
  moveCriterionAction,
  renameCriterionAction,
  setCriterionWeightAction,
} from '@/app/runde/[code]/admin/actions'
import { RowActions } from '@/components/admin/row-actions'
import { describedBy, FieldError, FormMessage } from '@/components/field-error'
import { marginNote } from '@/components/styles'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ActionState, FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { CRITERION_WEIGHTS, STRUCTURE_LOCK_HINT } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

type CriterionData = { id: string; name: string; position: number; bonus?: boolean; weight?: number }

function NameForm({
  action,
  initial,
  label,
  submitLabel,
  onDone,
  autoFocus,
  successMessage,
  bonusOption,
}: {
  action: FormAction
  initial?: string
  label: string
  submitLabel: string
  onDone?: () => void
  /** Focus the field on mount – the browser scrolls it into view */
  autoFocus?: boolean
  /** Confirmation shown at this form after it succeeded, e.g. "„Abgang“ hinzugefügt." */
  successMessage?: (name: string) => string
  /** Offer the "Als Zusatzpunkte" checkbox (adding only) */
  bonusOption?: boolean
}) {
  // The confirmation belongs to this form's own state – it never lingers on the page after other changes
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await keepInput(action)(prev, fd)
    if (!result?.ok || !successMessage) return result
    return { ...result, message: successMessage(String(fd.get('name') ?? '').trim()) }
  }, undefined)
  // Typing the next name hides the confirmation of the previous one
  const [dismissed, setDismissed] = useState<ActionState>(undefined)
  const id = useId()
  useEffect(() => {
    if (state?.ok) onDone?.()
  }, [state, onDone])
  const confirmation = state?.ok && state !== dismissed ? state.message : undefined
  return (
    <form action={formAction} noValidate className="flex flex-wrap items-start gap-2">
      <div className="min-w-48 flex-1">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          name="name"
          defaultValue={state?.values?.name ?? initial}
          maxLength={LIMITS.criterionName}
          autoFocus={autoFocus}
          onChange={() => setDismissed(state)}
          aria-invalid={!!state?.fieldErrors?.name}
          aria-describedby={describedBy(id, state?.fieldErrors?.name)}
          className="mt-2 h-12"
        />
        <FieldError fieldId={id} errors={state?.fieldErrors?.name} />
      </div>
      {bonusOption && (
        <label className="flex min-h-12 basis-full cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" name="bonus" defaultChecked={state?.values?.bonus === 'on'} className="size-5 shrink-0 accent-fir focus-visible:outline-2 focus-visible:outline-ring" />
          Als Zusatzpunkte (freiwillig, +0,1 je Stern)
        </label>
      )}
      <Button type="submit" size="lg" className={bonusOption ? 'h-12' : 'mt-7 h-12'} disabled={pending}>
        {submitLabel}
      </Button>
      <div className="basis-full empty:hidden">
        <FormMessage message={state?.ok ? undefined : state?.message} />
      </div>
      {successMessage && (
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {confirmation}
        </p>
      )}
    </form>
  )
}

/** "zählt 2×": saved as soon as it is picked. Only main criteria have a weight. */
function WeightSelect({ code, criterion, disabled }: { code: string; criterion: CriterionData; disabled: boolean }) {
  const [state, formAction] = useActionState(keepInput(setCriterionWeightAction.bind(null, code, criterion.id)), undefined)
  const id = useId()
  const weight = criterion.weight ?? 1
  return (
    <form action={formAction} className="flex items-center">
      <label htmlFor={id} className="sr-only">
        Gewicht von {criterion.name}
      </label>
      <select
        // A new weight from the server (after the refresh) replaces what the select shows
        key={weight}
        id={id}
        name="weight"
        defaultValue={String(weight)}
        disabled={disabled}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        aria-describedby={`${id}-status`}
        className="h-12 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
      >
        {CRITERION_WEIGHTS.map((w) => (
          <option key={w} value={w}>
            zählt {w}×
          </option>
        ))}
      </select>
      <span id={`${id}-status`} role="status" className="ml-2 text-sm text-destructive empty:hidden">
        {state && !state.ok ? state.message : ''}
      </span>
    </form>
  )
}

function CriterionRow({
  code,
  criterion,
  isFirst,
  isLast,
  isOnly,
  locked,
  weightLocked,
}: {
  code: string
  criterion: CriterionData
  isFirst: boolean
  isLast: boolean
  isOnly: boolean
  locked: boolean
  weightLocked: boolean
}) {
  const [editing, setEditing] = useState(false)
  return (
    <li className="border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="w-6 text-right text-sm text-muted-foreground">{criterion.position}</span>
        <p className="min-w-40 flex-1 truncate font-medium">{criterion.name}</p>
        {!criterion.bonus && <WeightSelect code={code} criterion={criterion} disabled={weightLocked} />}
        <RowActions
          label={criterion.name}
          moveUp={moveCriterionAction.bind(null, code, criterion.id, 'up')}
          moveDown={moveCriterionAction.bind(null, code, criterion.id, 'down')}
          upDisabled={locked || isFirst}
          downDisabled={locked || isLast}
          editLabel={`${criterion.name} umbenennen`}
          editing={editing}
          onToggleEdit={() => setEditing((v) => !v)}
          remove={{
            action: deleteCriterionAction.bind(null, code, criterion.id),
            disabled: locked || isOnly,
            label: `${criterion.name} entfernen`,
            title: `„${criterion.name}“ entfernen?`,
            description: 'Alle bereits vergebenen Sterne für dieses Kriterium werden gelöscht.',
            confirmLabel: 'Entfernen',
          }}
        />
      </div>
      {editing && (
        <div className="mt-3 pb-2">
          <NameForm
            action={renameCriterionAction.bind(null, code, criterion.id)}
            initial={criterion.name}
            label="Neuer Name"
            submitLabel="Speichern"
            autoFocus
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </li>
  )
}

function CriterionList({
  code,
  criteria,
  locked,
  weightLocked,
  className,
}: {
  code: string
  criteria: CriterionData[]
  locked: boolean
  weightLocked: boolean
  className?: string
}) {
  return (
    <ol className={cn('grid grid-cols-1 border-t border-border', className)}>
      {criteria.map((c, i) => (
        <CriterionRow
          key={c.id}
          code={code}
          criterion={c}
          isFirst={i === 0}
          isLast={i === criteria.length - 1}
          // The last main criterion can't go: a round needs one to be rated at all
          isOnly={criteria.length === 1 && !c.bonus}
          locked={locked}
          weightLocked={weightLocked}
        />
      ))}
    </ol>
  )
}

export function CriteriaManager({
  code,
  criteria,
  locked,
  weightLocked = false,
}: {
  code: string
  criteria: CriterionData[]
  /** Structure lock: adding, removing and moving criteria (setup only) */
  locked: boolean
  /** Weights stay changeable during the round, only the end fixes them */
  weightLocked?: boolean
}) {
  const main = criteria.filter((c) => !c.bonus)
  const bonus = criteria.filter((c) => c.bonus)
  return (
    <div className="grid grid-cols-1 gap-8">
      {locked && <p className={marginNote}>{STRUCTURE_LOCK_HINT}</p>}
      <CriterionList code={code} criteria={main} locked={locked} weightLocked={weightLocked} />
      {bonus.length > 0 && (
        <section aria-labelledby="bonus-criteria-heading">
          <h2 id="bonus-criteria-heading" className="text-sm font-medium">
            Zusatzpunkte
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Freiwillig für Gäste, jeder Stern bringt +0,1 obendrauf.</p>
          <CriterionList code={code} criteria={bonus} locked={locked} weightLocked={weightLocked} className="mt-2" />
        </section>
      )}
      {!locked && (
        <section>
          <NameForm
            action={addCriterionAction.bind(null, code)}
            label="Kriterium hinzufügen"
            submitLabel="Hinzufügen"
            successMessage={(name) => `„${name}“ hinzugefügt.`}
            bonusOption
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Neue Kriterien gelten auch für bereits abgegebene Bewertungen – deine Gäste werden gebeten, sie zu ergänzen.
          </p>
        </section>
      )}
    </div>
  )
}
