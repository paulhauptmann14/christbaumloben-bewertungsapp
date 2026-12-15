export type WineDetails = {
  /** Free-text note ("Süß & fruchtig"), shown on its own line and never on the share image */
  description: string | null
}
export type WineLike = { position: number; name: string } & WineDetails

/** Title and description of a wine as shown to guests. */
export function wineTitle(wine: WineLike): { title: string; description: string | null } {
  return { title: wine.name, description: wine.description || null }
}
