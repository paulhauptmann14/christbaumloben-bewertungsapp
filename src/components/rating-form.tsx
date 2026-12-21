'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { BottomBar } from '@/components/bottom-bar'
import { DrinkStepper } from '@/components/drink-stepper'
import { StarRating } from '@/components/star-rating'
import { textLink, textLinkFocus } from '@/components/styles'
import { Button } from '@/components/ui/button'
import { describedBy, FieldError } from '@/components/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useUnsavedGuard } from '@/components/unsaved-guard'
import { useRevealErrors } from '@/components/use-reveal-errors'
import type { ActionState, FormAction } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { ratingFields } from '@/lib/runde/pending-ratings'
import { KEPT_MESSAGE, withOfflineBuffer, type OfflineTarget } from './offline-rating-action'
import { usePendingRatings } from './pending-ratings'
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
  const onKept = (sent: FormData) => {
    // Only what was sent is kept: anything typed while the save was stuck is still unsaved
    const now = formRef.current ? ratingFields(new FormData(formRef.current)) : []
    if (JSON.stringify(now) === JSON.stringify(ratingFields(sent))) guard.markClean()
  }
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    (prev, fd) => (offline ? withOfflineBuffer(action, offline, main, onKept) : action)(prev, fd),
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

  // Opened again while the rating still waits on the phone: show that one, not the older state from the server.
  // Once only (the queue is known right after hydration), never after saving here – then the form is the newer state.
  const [adopted, setAdopted] = useState(false)
  if (keptEntry && !adopted) {
    setAdopted(true)
    const field = new Map(keptEntry.fields)
    const drinks = (name: string) => (field.get(name) ? Number(field.get(name)) : null)
    setValues(Object.fromEntries(criteria.flatMap((c) => (field.get(`c_${c.id}`) ? [[c.id, Number(field.get(`c_${c.id}`))]] : []))))
    setPraise(field.get('praise') ?? '')
    setBeer(drinks('beer'))
    setSchnaps(drinks('schnaps'))
    setBeerName(field.get('beerName') ?? '')
    setSchnapsName(field.get('schnapsName') ?? '')
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={() => setAdopted(true)} noValidate className="mt-8 grid gap-8">
      <div className="border-t border-border">
        {main.map((c) => (
          <StarRating
            key={c.id}
            name={`c_${c.id}`}
            label={c.name}
            min={c.scaleMin}
            max={c.scaleMax}
            value={values[c.id] ?? null}
            onChange={(v) => {
              // Arrow keys don't reach the swipe's click listener
              guard.markDirty()
              setValues((prev) => ({ ...prev, [c.id]: v }))
            }}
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
                onChange={(v) => {
                  // Backspace/Delete don't bubble to the swipe's click listener: mark the page unsaved here
                  guard.markDirty()
                  setValues((prev) => {
                    const next = { ...prev }
                    if (v === null) delete next[c.id]
                    else next[c.id] = v
                    return next
                  })
                }}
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
            onChange={(v) => {
              guard.markDirty()
              setBeer(v)
            }}
          />
          <DrinkStepper
            name="schnaps"
            label="Schnaps"
            lessLabel="Ein Schnaps weniger"
            moreLabel="Ein Schnaps mehr"
            value={schnaps}
            onChange={(v) => {
              guard.markDirty()
              setSchnaps(v)
            }}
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
            onChange={(e) => {
              guard.markDirty()
              setBeerName(e.target.value)
            }}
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
            onChange={(e) => {
              guard.markDirty()
              setSchnapsName(e.target.value)
            }}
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
