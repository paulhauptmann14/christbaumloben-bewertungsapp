import { fileSlug } from './ranking-card'

/** "03-familie-mueller-2.jpg": sorts by tree number, then by photo; unique through number and order */
export const photoFilename = (tree: { position: number; name: string | null }, nr: number) =>
  `${String(tree.position).padStart(2, '0')}-${fileSlug(tree.name ?? '') || 'baum'}-${nr}.jpg`

export const photosZipFilename = (roundName: string) => `${fileSlug(roundName) || 'christbaumloben'}-fotos.zip`
