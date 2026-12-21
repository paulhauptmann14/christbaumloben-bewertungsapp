'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { BottomBar } from '@/components/bottom-bar'
import { DrinkStepper } from '@/components/drink-stepper'
import { StarRating } from '@/components/star-rating'
import { marginNote, textLink, textLinkFocus } from '@/components/styles'
import { Button } from '@/components/ui/button'
import { describedBy, FieldError } from '@/components/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedGuard } from '@/components/unsaved-guard'
import { useRevealErrors } from '@/components/use-reveal-errors'
import type { ActionState, FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { isSavedRedirect, ratingFields } from '@/lib/runde/pending-ratings'
import { applyDraft, draftKey, sameFields, toFields, type RatingFields } from '@/lib/runde/rating-drafts'
import { KEPT_MESSAGE, withOfflineBuffer, type OfflineTarget } from './offline-rating-action'
import { usePendingRatings } from './pending-ratings'
import { dropDraft, keepDraft, useRefused, useStoredDraft } from './rating-drafts'
import { cn } from '@/lib/utils'

/** `bonus`: optional "Zusatzpunkte" – may stay empty */
type Criterion = { id: string; name: string; scaleMin: number; scaleMax: number; bonus?: boolean }

type RatingFormProps = {
  action: FormAction
  criteria: Criterion[]
  initialValues: Record<string, number>
  initialPraise: string
  isLast: boolean
  /** Drinks so far: the saved counts of this tree, else the guest's last ones; null = not given */
  initialBeer?: number | null
  initialSchnaps?: number | null
  /** Names of the drinks at THIS tree (saved ones only, never carried over from another tree) */
  initialBeerName?: string | null
  initialSchnapsName?: string | null
  /** Round and bound arguments of the save: without network the rating is kept on the phone */
  offline?: OfflineTarget
  /** Above the save button, e.g. what happened to ratings kept on the phone */
  barNotes?: ReactNode
}

export function RatingForm({
  action,
  criteria,
  initialValues,
  initialPraise,
  isLast,
  initialBeer = null,
  initialSchnaps = null,
  initialBeerName = null,
  initialSchnapsName = null,
  offline,
  barNotes,
}: RatingFormProps) {
  const guard = useUnsavedGuard()
  const main = criteria.filter((c) => !c.bonus)
  const formRef = useRef<HTMLFormElement>(null)
  // This form's rating that waits (or waited) on the phone. What was typed since the save is still unsaved
  const [accepted, setAccepted] = useState<{ savedAt: number; fields: RatingFields } | null>(null)
  const onKept = (sent: FormData, savedAt: number) => setAccepted({ savedAt, fields: toFields(ratingFields(sent)) })
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      if (!offline) return action(prev, fd)
      try {
        return await withOfflineBuffer(action, offline, main, onKept)(prev, fd)
      } catch (error) {
        if (isSavedRedirect(error)) dropDraft(draftKey(offline.treeId, offline.guest), toFields(ratingFields(fd)))
        throw error
      }
    },
    undefined,
  )
  // This tree's rating waits on the phone for network – it is not on the server yet
  const keptEntry = usePendingRatings(offline?.code).find((p) => p.treeId === offline?.treeId)
  const kept = keptEntry !== undefined
  useRevealErrors(formRef, state)
  // After a failed save, put the focus on the first row that still needs stars. The scrolling is
  // done by useRevealErrors (to the same [aria-invalid] element), so no second scroll here.
  useEffect(() => {
    if (!state?.fieldErrors) return
    formRef.current
      ?.querySelector<HTMLElement>('[role="radiogroup"][aria-invalid="true"] [role="radio"][tabindex="0"]')
      ?.focus({ preventScroll: true })
  }, [state])
  const [values, setValues] = useState<Record<string, number>>(initialValues)
  const [praise, setPraise] = useState(initialPraise)
  const [beer, setBeer] = useState<number | null>(initialBeer)
  const [schnaps, setSchnaps] = useState<number | null>(initialSchnaps)
  const [beerName, setBeerName] = useState(initialBeerName ?? '')
  const [schnapsName, setSchnapsName] = useState(initialSchnapsName ?? '')
  const bonus = criteria.filter((c) => c.bonus)

  const fields: RatingFields = {
    ...Object.fromEntries(criteria.map((c) => [`c_${c.id}`, String(values[c.id] ?? '')])),
    praise,
    beer: String(beer ?? ''),
    schnaps: String(schnaps ?? ''),
    beerName,
    schnapsName,
  }
  const fill = (next: RatingFields) => {
    const drinks = (name: string) => (next[name] ? Number(next[name]) : null)
    setValues(Object.fromEntries(criteria.flatMap((c) => (next[`c_${c.id}`] ? [[c.id, Number(next[`c_${c.id}`])]] : []))))
    setPraise(next.praise ?? '')
    setBeer(drinks('beer'))
    setSchnaps(drinks('schnaps'))
    setBeerName(next.beerName ?? '')
    setSchnapsName(next.schnapsName ?? '')
  }
  const initial: RatingFields = {
    ...Object.fromEntries(criteria.map((c) => [`c_${c.id}`, String(initialValues[c.id] ?? '')])),
    praise: initialPraise,
    beer: String(initialBeer ?? ''),
    schnaps: String(initialSchnaps ?? ''),
    beerName: initialBeerName ?? '',
    schnapsName: initialSchnapsName ?? '',
  }

  // What counts as saved: the rating kept on the phone (also once it was sent and left the queue) unless the
  // server refused it, else what the form was filled with. Not `initial`: news from the server are no edit.
  const [filled, setFilled] = useState(initial)
  const refused = useRefused(offline?.treeId, accepted?.savedAt)
  const base = accepted && !refused ? accepted.fields : filled
  const unsaved = !sameFields(fields, base)

  // Opened again: start with the rating that waits on the phone, and on top what was entered but never saved.
  // Once only, as soon as the phone's storage can be read – after that the form is the newer state.
  const key = offline && draftKey(offline.treeId, offline.guest)
  const draft = useStoredDraft(key)
  const [adopted, setAdopted] = useState(false)
  const [restored, setRestored] = useState(false)
  if (draft !== undefined && !adopted) {
    setAdopted(true)
    const start = keptEntry ? toFields(keptEntry.fields) : initial
    const next = draft ? applyDraft(start, draft) : start
    if (!sameFields(next, initial)) fill(next)
    if (!sameFields(next, start)) setRestored(true)
    if (keptEntry) setAccepted({ savedAt: keptEntry.savedAt, fields: start })
  }

  // The page was refreshed with news (rated on another device, drinks counted on): an untouched form follows
  const initialKey = JSON.stringify(initial)
  const [seenKey, setSeenKey] = useState(initialKey)
  if (adopted && initialKey !== seenKey) {
    setSeenKey(initialKey)
    if (!unsaved && !keptEntry) {
      fill(initial)
      setFilled(initial)
      setAccepted(null)
    }
  }

  // The one place that knows whether leaving would lose something. Every change goes to the phone at once: a
  // reload gives no time for a last word
  const fieldsKey = JSON.stringify(fields)
  const baseKey = JSON.stringify(base)
  const { markDirty, markClean } = guard
  useEffect(() => {
    if (!adopted) return
    if (unsaved) {
      if (key) keepDraft(key, JSON.parse(fieldsKey), JSON.parse(baseKey))
      markDirty()
    } else {
      if (key) dropDraft(key)
      markClean()
    }
  }, [key, adopted, unsaved, fieldsKey, baseKey, markDirty, markClean])

  const discard = () => {
    fill(base)
    setRestored(false)
    // The button goes away: keep the focus in the form
    formRef.current?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus({ preventScroll: true })
  }

  return (
    <form ref={formRef} action={formAction} noValidate className="mt-8 grid gap-8">
      {restored && unsaved && (
        <div className={cn(marginNote, 'flex flex-wrap items-center justify-between gap-x-4')}>
          <p>Angefangene Bewertung wiederhergestellt – noch nicht gespeichert.</p>
          <button type="button" onClick={discard} className={cn(textLink, textLinkFocus, 'text-foreground')}>
            Verwerfen
          </button>
        </div>
      )}
      <div className="border-t border-border">
        {main.map((c) => (
          <StarRating
            key={c.id}
            name={`c_${c.id}`}
            label={c.name}
            min={c.scaleMin}
            max={c.scaleMax}
            value={values[c.id] ?? null}
            onChange={(v) => setValues((prev) => ({ ...prev, [c.id]: v }))}
            invalid={!!state?.fieldErrors?.[`c_${c.id}`] && values[c.id] === undefined}
          />
        ))}
      </div>

      {bonus.length > 0 && (
        <section aria-labelledby="bonus-heading">
          <h2 id="bonus-heading" className="font-display text-xl font-medium">
            Zusatzpunkte
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Freiwillig – jeder Stern bringt +0,1.</p>
          <div className="mt-2 border-t border-border">
            {bonus.map((c) => (
              <StarRating
                key={c.id}
                name={`c_${c.id}`}
                label={c.name}
                min={c.scaleMin}
                max={c.scaleMax}
                value={values[c.id] ?? null}
                clearable
                onChange={(v) =>
                  setValues((prev) => {
                    const next = { ...prev }
                    if (v === null) delete next[c.id]
                    else next[c.id] = v
                    return next
                  })
                }
              />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="drinks-heading">
        <h2 id="drinks-heading" className="font-display text-xl font-medium">
          Getränke bisher
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Zur Beurteilung der Zurechnungsfähigkeit: Wie viel hast du bis jetzt getrunken?
        </p>
        <div className="mt-2 border-t border-border">
          <DrinkStepper
            name="beer"
            label="Bier"
            lessLabel="Ein Bier weniger"
            moreLabel="Ein Bier mehr"
            value={beer}
            onChange={setBeer}
          />
          <DrinkStepper
            name="schnaps"
            label="Schnaps"
            lessLabel="Ein Schnaps weniger"
            moreLabel="Ein Schnaps mehr"
            value={schnaps}
            onChange={setSchnaps}
          />
        </div>
      </section>

      <div>
        <Label htmlFor="praise" className="text-sm font-normal text-muted-foreground">
          Dein Lob (freiwillig)
        </Label>
        <Textarea
          id="praise"
          name="praise"
          value={praise}
          onChange={(e) => setPraise(e.target.value)}
          maxLength={LIMITS.ratingPraise}
          rows={3}
          aria-describedby="praise-hint"
          placeholder="Was gefällt dir an dem Baum?"
          className="mt-2 min-h-26 bg-card px-3 py-3 text-base leading-6"
        />
        <p id="praise-hint" className="mt-2 text-sm text-muted-foreground">
          Wird am Ende ohne deinen Namen allen gezeigt.
        </p>
      </div>

      <section aria-labelledby="drink-names-heading" className="grid gap-4">
        <h2 id="drink-names-heading" className="sr-only">
          Was du hier getrunken hast
        </h2>
        <div>
          <Label htmlFor="beerName" className="text-sm font-normal text-muted-foreground">
            Welches Bier?
          </Label>
          <Input
            id="beerName"
            name="beerName"
            type="text"
            value={beerName}
            onChange={(e) => setBeerName(e.target.value)}
            maxLength={LIMITS.drinkName}
            placeholder="z. B. Augustiner Helles"
            aria-invalid={state?.fieldErrors?.beerName ? true : undefined}
            aria-describedby={describedBy('beerName', state?.fieldErrors?.beerName)}
            className="mt-2 h-12 bg-card text-base"
          />
          <FieldError fieldId="beerName" errors={state?.fieldErrors?.beerName} />
        </div>
        <div>
          <Label htmlFor="schnapsName" className="text-sm font-normal text-muted-foreground">
            Welcher Schnaps?
          </Label>
          <Input
            id="schnapsName"
            name="schnapsName"
            type="text"
            value={schnapsName}
            onChange={(e) => setSchnapsName(e.target.value)}
            maxLength={LIMITS.drinkName}
            placeholder="z. B. Williams"
            aria-invalid={state?.fieldErrors?.schnapsName ? true : undefined}
            aria-describedby={describedBy('schnapsName', state?.fieldErrors?.schnapsName)}
            className="mt-2 h-12 bg-card text-base"
          />
          <FieldError fieldId="schnapsName" errors={state?.fieldErrors?.schnapsName} />
        </div>
      </section>

      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
          {/* Full reload: the tree at this number has changed, the form must start over */}
          {state.reload && (
            <a href="" className={cn(textLink, textLinkFocus, 'flex w-fit text-foreground')}>
              Seite neu laden
            </a>
          )}
        </p>
      )}

      <BottomBar>
        {barNotes}
        {/* Always rendered, so the screen reader hears the switch to "kept on the phone" */}
        <p role="status" className={cn('text-sm text-muted-foreground', kept && 'mb-3')}>
          {kept && (
            <>
              <span className="font-medium text-foreground">Wartet auf Netz.</span> {KEPT_MESSAGE}
            </>
          )}
        </p>
        <Button type="submit" size="main" disabled={pending}>
          {pending ? 'Speichert …' : isLast ? 'Speichern & fertig' : 'Speichern & weiter'}
        </Button>
      </BottomBar>
    </form>
  )
}
