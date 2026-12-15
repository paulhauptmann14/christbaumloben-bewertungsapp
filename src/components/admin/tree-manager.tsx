'use client'

import { useActionState, useEffect, useId, useRef, useState } from 'react'
import {
  addTreeAction,
  deleteTreeAction,
  moveTreeAction,
  updateTreeAction,
} from '@/app/runde/[code]/admin/actions'
import { RowActions } from '@/components/admin/row-actions'
import { KEEP_PHOTO, submitPhotoChoice, TreePhotoInput, type PhotoChoice } from '@/components/admin/tree-photo-input'
import { TreePhoto } from '@/components/tree-photo'
import { describedBy, FieldError } from '@/components/field-error'
import { TreeRing } from '@/components/tree-ring'
import { InfoPopover } from '@/components/info-popover'
import { RequiredLegend, RequiredMark } from '@/components/required-mark'
import { marginNote } from '@/components/styles'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { treeFacts, type TreeLike } from '@/lib/runde/display'
import { SPECIES_LABELS, TREE_SPECIES } from '@/lib/runde/species'
import { TREE_LOCK_HINT, TREE_REORDER_INFO } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

/** `photoUrl`: signed URL of the tree's photo (null/absent: none) */
type TreeRowData = { id: string; photoUrl?: string | null } & TreeLike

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
  inputMode,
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
  inputMode?: 'numeric'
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
        inputMode={inputMode}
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

function TreeForm({
  code,
  action,
  initial,
  submitLabel,
  onDone,
}: {
  code: string
  action: FormAction
  initial?: TreeRowData
  submitLabel: string
  onDone?: () => void
}) {
  const [state, formAction, pending] = useActionState(action, undefined)
  const id = useId()
  const errors = state?.fieldErrors ?? {}
  const values = state?.values

  // The photo is handled after the tree itself is saved (a new tree has no ID before that)
  const [photo, setPhoto] = useState<PhotoChoice>(KEEP_PHOTO)
  const [reading, setReading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const handled = useRef<unknown>(undefined)

  useEffect(() => {
    if (!state?.ok || handled.current === state) return
    handled.current = state
    const treeId = state.treeId ?? initial?.id
    void (async () => {
      if (treeId && photo.kind !== 'keep') {
        setUploading(true)
        const message = await submitPhotoChoice(code, treeId, photo)
        setUploading(false)
        setPhoto(KEEP_PHOTO)
        if (message) {
          setPhotoError(`${initial ? 'Änderungen' : 'Baum'} gespeichert. ${message}`)
          return
        }
      }
      setPhotoError(null)
      onDone?.()
    })()
  }, [state, photo, code, initial, onDone])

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
        maxLength={LIMITS.treeName}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-species`}>Baumart</Label>
          <select
            id={`${id}-species`}
            name="species"
            defaultValue={values?.species ?? initial?.species ?? ''}
            aria-invalid={!!errors.species}
            aria-describedby={describedBy(`${id}-species`, errors.species)}
            className="mt-2 h-12 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
          >
            <option value="">Keine Angabe</option>
            {TREE_SPECIES.map((key) => (
              <option key={key} value={key}>
                {SPECIES_LABELS[key]}
              </option>
            ))}
          </select>
          <FieldError fieldId={`${id}-species`} errors={errors.species} />
        </div>
        <TextField
          formId={id}
          name="heightCm"
          label="Höhe in cm"
          placeholder="z. B. 220"
          inputMode="numeric"
          defaultValue={values?.heightCm ?? (initial?.heightCm == null ? '' : String(initial.heightCm))}
          errors={errors.heightCm}
          maxLength={3}
        />
      </div>
      <TextField
        formId={id}
        name="description"
        label="Beschreibung"
        placeholder="z. B. nur Strohsterne"
        defaultValue={values?.description ?? initial?.description ?? ''}
        errors={errors.description}
        maxLength={LIMITS.treeDescription}
      />
      <TreePhotoInput
        id={`${id}-photo`}
        currentUrl={initial?.photoUrl}
        choice={photo}
        onChange={setPhoto}
        onReadingChange={setReading}
        error={photoError}
      />
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="h-12" disabled={pending || reading || uploading}>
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

function TreeRow({
  code,
  tree,
  isFirst,
  isLast,
  locked,
}: {
  code: string
  tree: TreeRowData
  isFirst: boolean
  isLast: boolean
  locked: boolean
}) {
  const [editing, setEditing] = useState(false)

  return (
    <li className="border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <TreeRing seed={tree.position} size={48}>
          <span className="font-display text-lg">{tree.position}</span>
        </TreeRing>
        <TreePhoto url={tree.photoUrl} alt="" variant="thumb" />
        <div className="min-w-40 flex-1">
          <p className="truncate font-medium">{tree.name}</p>
          {treeFacts(tree) && <p className="truncate text-sm text-muted-foreground">{treeFacts(tree)}</p>}
          {tree.description && <p className="truncate text-sm text-muted-foreground">{tree.description}</p>}
        </div>
        <RowActions
          label={`Baum #${tree.position}`}
          moveUp={moveTreeAction.bind(null, code, tree.id, 'up')}
          moveDown={moveTreeAction.bind(null, code, tree.id, 'down')}
          upDisabled={isFirst}
          downDisabled={isLast}
          editLabel={`Baum #${tree.position} bearbeiten`}
          editing={editing}
          onToggleEdit={() => setEditing((v) => !v)}
          remove={{
            action: deleteTreeAction.bind(null, code, tree.id),
            disabled: locked,
            label: `Baum #${tree.position} löschen`,
            title: `Baum #${tree.position} löschen?`,
            description:
              'Alle Bewertungen dieses Baums werden ebenfalls gelöscht. Die folgenden Bäume rücken eine Nummer nach vorn.',
            confirmLabel: 'Löschen',
          }}
        />
      </div>
      {editing && (
        <div className="mt-3 pb-2">
          <TreeForm
            code={code}
            action={updateTreeAction.bind(null, code, tree.id)}
            initial={tree}
            submitLabel="Speichern"
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </li>
  )
}

export function TreeManager({
  code,
  trees,
  locked,
}: {
  code: string
  trees: TreeRowData[]
  locked: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-8">
      {locked && (
        <div className="flex items-start gap-1">
          <p className={cn(marginNote, 'flex-1 self-center')}>{TREE_LOCK_HINT}</p>
          <InfoPopover label="Umsortieren oder falschen Baum bewertet?">{TREE_REORDER_INFO}</InfoPopover>
        </div>
      )}
      {trees.length === 0 ? (
        <p className="text-muted-foreground">Noch keine Bäume. Füg den ersten hinzu.</p>
      ) : (
        <ol className="grid grid-cols-1 border-t border-border">
          {trees.map((tree, i) => (
            <TreeRow
              key={tree.id}
              code={code}
              tree={tree}
              isFirst={i === 0}
              isLast={i === trees.length - 1}
              locked={locked}
            />
          ))}
        </ol>
      )}
      <section aria-labelledby="add-tree-heading">
        <h2 id="add-tree-heading" className="mb-4 font-display text-xl font-medium">
          Baum #{trees.length + 1} hinzufügen
        </h2>
        <TreeForm code={code} action={addTreeAction.bind(null, code)} submitLabel="Baum hinzufügen" />
      </section>
    </div>
  )
}
