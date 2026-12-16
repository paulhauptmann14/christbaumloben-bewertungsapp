/**
 * Maximum lengths of user input, in characters. The schemas in validation.ts enforce them on the server,
 * the forms repeat them as `maxLength` so the browser stops typing at the same point.
 */
export const LIMITS = {
  roundName: 60,
  roundDescription: 300,
  guestName: 40,
  treeName: 60,
  treeDescription: 200,
  /** Tree height in cm */
  treeHeightMin: 30,
  treeHeightMax: 600,
  criterionName: 40,
  ratingPraise: 280,
  /** Optional name of the beer / schnaps a guest drank at a tree */
  drinkName: 60,
  /** Beer / schnaps counter per rating: 0..drinksMax */
  drinksMax: 99,
  pin: 12,
  /** Rejoin link token as bound from the client (UUID + '.' + 22 characters, with headroom) */
  rejoinLink: 100,
} as const
