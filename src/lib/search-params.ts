/** Far above any round, far below what a Postgres integer holds */
const MAX_POSITION = 9999

/** Tree number from the URL (`/baum/[nr]`, `?saved=`): a whole number from 1 on, otherwise undefined. */
export function parsePosition(value: string | undefined): number | undefined {
  if (!value) return undefined
  const position = Number(value)
  return Number.isInteger(position) && position >= 1 && position <= MAX_POSITION ? position : undefined
}
