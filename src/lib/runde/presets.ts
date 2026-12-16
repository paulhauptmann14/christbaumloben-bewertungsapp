/** Rating systems: since the Christbaumloben everything is rated with 1–5 stars, the result is 0–5. */
export const SCALE_KEYS = ['five'] as const
export type Scale = (typeof SCALE_KEYS)[number]

/** Range of the final score; stars (1–5) map linearly from 0 to `max` above `base`. */
export const SCALES: Record<Scale, { base: number; max: number; decimals: number }> = {
  five: { base: 0, max: 5, decimals: 1 },
}

export const PRESET_KEYS = ['detailed', 'simple', 'classic'] as const
export type PresetKey = (typeof PRESET_KEYS)[number]

/** `bonus`: optional "Zusatzpunkte" – each star adds a bit on top of the main score */
type PresetCriterion = { name: string; weight: number; bonus?: true }

type Preset = {
  label: string
  hint: string
  scale: Scale
  /** weight = how much the criterion counts; only the ratio between criteria matters */
  criteria: readonly PresetCriterion[]
}

const CLASSIC_CRITERIA = [
  { name: 'Wuchs & Form', weight: 1 },
  { name: 'Schmuck', weight: 1 },
  { name: 'Beleuchtung', weight: 1 },
  { name: 'Spitze', weight: 1 },
  { name: 'Gesamteindruck', weight: 1 },
] as const

const DETAILED_CRITERIA = [
  { name: 'Nadeldichte', weight: 1 },
  { name: 'Beleuchtung', weight: 1 },
  { name: 'Baumschmuck', weight: 1 },
  { name: 'Form & Symmetrie', weight: 1 },
  { name: 'Größe im Verhältnis zum Raum', weight: 1 },
  { name: 'Geruch', weight: 1 },
  { name: 'Gestaltung Baumspitze', weight: 1 },
  { name: 'Zusätzliche Elemente (Krippe etc.)', weight: 1, bonus: true },
  { name: 'USPs & Easter Eggs', weight: 1, bonus: true },
] as const

/** Preset used when a round is created */
export const DEFAULT_PRESET: PresetKey = 'detailed'

/** Starting values only – criteria are copied into each round on creation. */
export const PRESETS: Record<PresetKey, Preset> = {
  detailed: {
    label: 'Ausführlich',
    hint: 'Sieben Kriterien von Nadeldichte bis Baumspitze, dazu freiwillige Zusatzpunkte.',
    scale: 'five',
    criteria: DETAILED_CRITERIA,
  },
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
}

export const SCALE_LABELS: Record<Scale, string> = {
  five: '5-Sterne-Skala',
}

type CriterionShape = { name: string; weight: number; bonus?: boolean }

/** Same scale and the same criteria (names, weights and bonus flag, in any order) as the preset? */
export function matchesPreset(key: PresetKey, scale: Scale, criteria: readonly CriterionShape[]): boolean {
  const preset = PRESETS[key]
  return (
    preset.scale === scale &&
    preset.criteria.length === criteria.length &&
    preset.criteria.every((c) =>
      criteria.some((x) => x.name === c.name && x.weight === c.weight && (x.bonus ?? false) === ('bonus' in c && c.bonus === true)),
    )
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
