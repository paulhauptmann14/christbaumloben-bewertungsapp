'use client'

import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { KEEP_PHOTO, submitPhotoChoice, TreePhotoInput, type PhotoChoice } from '@/components/admin/tree-photo-input'
import { describedBy, FieldError, FormMessage } from '@/components/field-error'
import { RequiredLegend, RequiredMark } from '@/components/required-mark'
import { keepInput } from '@/components/keep-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ActionState, FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import type { TreeLike } from '@/lib/runde/display'
import { SPECIES_LABELS, TREE_SPECIES } from '@/lib/runde/species'
import type { TreeGallery } from '@/lib/photo/gallery'

/** `photoUrl`: signed URL of the tree's title photo (null/absent: none); `gallery`: all its photos */
export type TreeRowData = { id: string; photoUrl?: string | null; gallery?: TreeGallery } & TreeLike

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

export function TreeForm({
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
  /** Saved (and the photo uploaded, if any); gets the action's result, e.g. the new tree's number */
  onDone?: (result?: ActionState) => void
}) {
  const [state, formAction, pending] = useActionState(keepInput(action), undefined)
  const id = useId()
  const errors = state?.fieldErrors ?? {}
  const values = state?.values

  // A new tree's first photo is uploaded after the tree itself is saved (it has no ID before that).
  // An existing tree's photos are managed in its gallery, not in this form.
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
          setPhotoError(`Baum gespeichert. ${message}`)
          return
        }
      }
      setPhotoError(null)
      onDone?.(state)
    })()
  }, [state, photo, code, initial, onDone])

  return (
    <form action={formAction} noValidate className="grid grid-cols-1 gap-4">
      <RequiredLegend className="text-sm text-muted-foreground" />
      <TextField
        formId={id}
        name="name"
        label="Baumbesitzer"
        placeholder="z. B. Familie Huber"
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
      {!initial && (
        <TreePhotoInput
          id={`${id}-photo`}
          choice={photo}
          onChange={setPhoto}
          onReadingChange={setReading}
          error={photoError}
        />
      )}
      <FormMessage message={state?.message} />
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="h-12" disabled={pending || reading || uploading}>
          {submitLabel}
        </Button>
        {onDone && (
          <Button type="button" variant="ghost" size="lg" className="h-12" onClick={() => onDone()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  )
}
