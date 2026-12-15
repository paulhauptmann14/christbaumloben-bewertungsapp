/** Rating systems: since the Christbaumloben everything is rated with 1–5 stars, the result is 0–5. */
export const SCALE_KEYS = ['five'] as const
export type Scale = (typeof SCALE_KEYS)[number]

/** Range of the final score; stars (1–5) map linearly from 0 to `max` above `base`. */
export const SCALES: Record<Scale, { base: number; max: number; decimals: number }> = {
  five: { base: 0, max: 5, decimals: 1 },
}

export const PRESET_KEYS = ['simple', 'classic', 'schnaps'] as const
export type PresetKey = (typeof PRESET_KEYS)[number]

type Preset = {
  label: string
  hint: string
  scale: Scale
  /** weight = how much the criterion counts; only the ratio between criteria matters */
  criteria: readonly { name: string; weight: number }[]
}

const CLASSIC_CRITERIA = [
  { name: 'Wuchs & Form', weight: 1 },
  { name: 'Schmuck', weight: 1 },
  { name: 'Beleuchtung', weight: 1 },
  { name: 'Spitze', weight: 1 },
  { name: 'Gesamteindruck', weight: 1 },
] as const

/** Starting values only – criteria are copied into each round on creation. */
export const PRESETS: Record<PresetKey, Preset> = {
  simple: {
    label: 'Einfach',
    hint: 'Nur ein Gesamteindruck – für viele Bäume an einem Abend.',
    scale: 'five',
    criteria: [{ name: 'Gesamteindruck', weight: 1 }],
  },
  classic: {
    label: 'Klassisch',
    hint: 'Wuchs, Schmuck, Beleuchtung, Spitze und Gesamteindruck – alles zählt gleich.',
    scale: 'five',
    criteria: CLASSIC_CRITERIA,
  },
  schnaps: {
    label: 'Mit Schnaps',
    hint: 'Wie Klassisch, dazu der Schnaps des Hauses – denn der gehört beim Loben dazu.',
    scale: 'five',
    criteria: [...CLASSIC_CRITERIA, { name: 'Schnaps des Hauses', weight: 1 }],
  },
}

export const SCALE_LABELS: Record<Scale, string> = {
  five: '5-Sterne-Skala',
}

type CriterionShape = { name: string; weight: number }

/** Same scale and the same criteria (names and weights, in any order) as the preset? */
export function matchesPreset(key: PresetKey, scale: Scale, criteria: readonly CriterionShape[]): boolean {
  const preset = PRESETS[key]
  return (
    preset.scale === scale &&
    preset.criteria.length === criteria.length &&
    preset.criteria.every((c) => criteria.some((x) => x.name === c.name && x.weight === c.weight))
  )
}

/** Which preset a round currently uses, or null for customized criteria. Pass the criteria in order. */
export function detectPreset(scale: Scale, criteria: readonly CriterionShape[]): PresetKey | null {
  return PRESET_KEYS.find((key) => matchesPreset(key, scale, criteria)) ?? null
}

/** "Klassisch" or, for customized criteria, "Eigene Kriterien". */
export function ratingSystemLabel(scale: Scale, criteria: readonly CriterionShape[]): string {
  const key = detectPreset(scale, criteria)
  return key ? PRESETS[key].label : 'Eigene Kriterien'
}
