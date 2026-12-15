import { SPECIES_LABELS, type TreeSpecies } from './species'

export type TreeDetails = {
  /** Free text ("Nur Strohsterne"), shown on its own line and never on the share image */
  description: string | null
}
/** Species and height, when the source has them (results and share image don't) */
export type TreeFacts = { species?: TreeSpecies | null; heightCm?: number | null }
export type TreeLike = { position: number; name: string } & TreeDetails & TreeFacts

/** 220 → "2,20 m" */
export function formatHeight(heightCm: number): string {
  return `${(heightCm / 100).toFixed(2).replace('.', ',')} m`
}

/** "Nordmanntanne · 2,20 m" – only what is known, or null when nothing is. */
export function treeFacts(tree: TreeFacts): string | null {
  const parts = [
    tree.species ? SPECIES_LABELS[tree.species] : null,
    tree.heightCm == null ? null : formatHeight(tree.heightCm),
  ].filter((p): p is string => p !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** Title, species/height line and description of a tree as shown to guests. */
export function treeTitle(tree: TreeLike): { title: string; facts: string | null; description: string | null } {
  return { title: tree.name, facts: treeFacts(tree), description: tree.description || null }
}
