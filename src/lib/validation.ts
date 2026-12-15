import { z } from 'zod'
import type { ActionState } from '@/lib/action-state'
import { LIMITS } from '@/lib/limits'
import { normalizeCode } from '@/lib/runde/code'
import { PRESET_KEYS } from '@/lib/runde/presets'
import { TREE_SPECIES } from '@/lib/runde/species'
import { STATUS_KEYS } from '@/lib/runde/rules'

export function formValue(fd: FormData, key: string): string {
  const value = fd.get(key)
  return typeof value === 'string' ? value : ''
}

/** Failed parse → field errors for the form, plus the entered values so nothing gets lost. */
export function invalid(error: z.ZodError, values?: Record<string, string>): ActionState {
  return { fieldErrors: z.flattenError(error).fieldErrors, values }
}

const roundName = z
  .string()
  .trim()
  .min(1, 'Wie soll deine Runde heißen?')
  .max(LIMITS.roundName, `Maximal ${LIMITS.roundName} Zeichen.`)

/** Free text under the round name. CRLF counts as one character, like a textarea's maxLength; blank lines squeezed. */
const roundDescription = z
  .string()
  .transform((v) => v.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
  .pipe(z.string().max(LIMITS.roundDescription, `Maximal ${LIMITS.roundDescription} Zeichen.`))
  .transform((v) => (v === '' ? null : v))

export const createRoundSchema = z.object({
  name: roundName,
  description: roundDescription,
  preset: z.enum(PRESET_KEYS, { error: 'Bitte wähle ein Bewertungssystem.' }),
  pin: z.string().regex(new RegExp(`^\\d{4,${LIMITS.pin}}$`), `Die PIN besteht aus 4 bis ${LIMITS.pin} Ziffern.`),
})

export const settingsSchema = z.object({
  name: roundName,
  description: roundDescription,
})

export const joinSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Bitte gib deinen Namen ein.')
    .max(LIMITS.guestName, `Maximal ${LIMITS.guestName} Zeichen.`),
})

export const adminLoginSchema = z.object({
  code: z
    .string()
    .transform((v) => normalizeCode(v))
    .pipe(z.string({ error: 'Der Code hat 6 Zeichen, z. B. 7KX92P.' })),
  pin: z.string().min(1, 'Bitte gib die PIN ein.'),
})

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maximal ${max} Zeichen.`)
    .transform((v) => (v === '' ? null : v))

/** Optional select: '' (nothing chosen) → null, anything unknown is refused */
const optionalSpecies = z
  .string()
  .optional()
  .transform((v) => v ?? '')
  .pipe(z.union([z.literal(''), z.enum(TREE_SPECIES)], { error: 'Bitte wähle eine Baumart aus der Liste.' }))
  .transform((v) => (v === '' ? null : v))

/** Optional whole number of centimetres from a text field: '' → null */
const optionalHeight = z
  .string()
  .optional()
  .transform((v) => (v ?? '').trim())
  .pipe(
    z
      .string()
      .regex(/^\d*$/, 'Bitte gib die Höhe in ganzen Zentimetern an, z. B. 220.')
      .transform((v) => (v === '' ? null : Number(v)))
      .pipe(
        z
          .number()
          .int()
          .min(LIMITS.treeHeightMin, `Die Höhe liegt zwischen ${LIMITS.treeHeightMin} und ${LIMITS.treeHeightMax} cm.`)
          .max(LIMITS.treeHeightMax, `Die Höhe liegt zwischen ${LIMITS.treeHeightMin} und ${LIMITS.treeHeightMax} cm.`)
          .nullable(),
      ),
  )

export const treeInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Bitte gib einen Namen ein.')
    .max(LIMITS.treeName, `Maximal ${LIMITS.treeName} Zeichen.`),
  species: optionalSpecies,
  heightCm: optionalHeight,
  description: optionalText(LIMITS.treeDescription).optional().transform((v) => v ?? null),
})
export type TreeInput = z.output<typeof treeInputSchema>

/** Praise under a rating: trimmed, empty → null */
export const ratingPraiseSchema = z
  .string()
  .trim()
  .max(LIMITS.ratingPraise, `Maximal ${LIMITS.ratingPraise} Zeichen.`)
  .transform((v) => (v === '' ? null : v))

export const criterionNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Bitte gib einen Namen ein.')
    .max(LIMITS.criterionName, `Maximal ${LIMITS.criterionName} Zeichen.`),
})

/** Bound arguments of server actions come from the client – always validate. */
export const idSchema = z.uuid()
export const directionSchema = z.enum(['up', 'down'])
/** A tree number as shown to the guest ("Baum #n") */
export const positionSchema = z.number().int().min(1)
export type Direction = z.infer<typeof directionSchema>
export const statusSchema = z.enum(STATUS_KEYS)

type RatingCriterionScale = { id: string; name?: string; scaleMin: number; scaleMax: number }
type ParsedRating =
  | { ok: true; values: Record<string, number>; praise: string | null }
  | { ok: false; fieldErrors: Record<string, string[]>; message: string }

/** "Geschmack" / "Geruch und Geschmack" / "Geruch, Farbe und Geschmack" */
function joinNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`
}

function missingStarsMessage(names: string[]): string {
  // Without names (or with a blank one) the sentence would read oddly – fall back to the generic one
  if (names.length === 0 || names.some((n) => !n.trim())) return 'Bitte vergib für jedes Kriterium Sterne.'
  return `Bei ${joinNames(names)} fehlen noch Sterne.`
}

/** Form fields: `c_<criterionId>` per criterion, `praise` optional. */
export function parseRatingForm(fd: FormData, criteria: RatingCriterionScale[]): ParsedRating {
  const values: Record<string, number> = {}
  const fieldErrors: Record<string, string[]> = {}
  const missing: string[] = []

  for (const c of criteria) {
    const raw = formValue(fd, `c_${c.id}`)
    const value = Number(raw)
    if (raw === '' || !Number.isInteger(value) || value < c.scaleMin || value > c.scaleMax) {
      fieldErrors[`c_${c.id}`] = ['Bitte vergib Sterne.']
      missing.push(c.name ?? '')
    } else {
      values[c.id] = value
    }
  }

  const praise = formValue(fd, 'praise').trim()
  if (praise.length > LIMITS.ratingPraise) fieldErrors.praise = [`Maximal ${LIMITS.ratingPraise} Zeichen.`]

  if (Object.keys(fieldErrors).length > 0) {
    const messages = []
    if (missing.length > 0) messages.push(missingStarsMessage(missing))
    if (fieldErrors.praise) messages.push(`Das Lob ist zu lang. Maximal ${LIMITS.ratingPraise} Zeichen.`)
    return { ok: false, fieldErrors, message: messages.join(' ') }
  }
  return { ok: true, values, praise: praise === '' ? null : praise }
}
