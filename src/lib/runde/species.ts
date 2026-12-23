export const TREE_SPECIES = [
  'nordmann',
  'fichte',
  'blaufichte',
  'nobilis',
  'kiefer',
  'douglasie',
  'birke',
  'kuenstlich',
  'andere',
] as const
export type TreeSpecies = (typeof TREE_SPECIES)[number]

export const SPECIES_LABELS: Record<TreeSpecies, string> = {
  nordmann: 'Nordmanntanne',
  fichte: 'Fichte',
  blaufichte: 'Blaufichte',
  nobilis: 'Nobilistanne',
  kiefer: 'Kiefer',
  douglasie: 'Douglasie',
  birke: 'Birke',
  kuenstlich: 'Künstlich',
  andere: 'Andere',
}

/** Known species key or null – for values that come from a form or the database. */
export function parseSpecies(value: unknown): TreeSpecies | null {
  return TREE_SPECIES.find((s) => s === value) ?? null
}
