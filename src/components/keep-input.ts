import type { ActionState, FormAction } from '@/lib/action-state'
import { isNextSignal } from '@/lib/runde/pending-ratings'

export const NOT_SENT = 'Das hat nicht geklappt. Prüf dein Netz und versuch es gleich nochmal.'

/** Never put back into a page */
const SECRET = new Set(['pin'])

/**
 * A form action that survives a dropped connection: without this, a request that never reaches the server throws,
 * and the error page replaces the form with everything typed into it.
 */
export function keepInput(action: FormAction): FormAction {
  return async (prev, fd): Promise<ActionState> => {
    try {
      return await action(prev, fd)
    } catch (error) {
      if (isNextSignal(error)) throw error
      const values: Record<string, string> = {}
      for (const [name, value] of fd.entries()) {
        if (typeof value === 'string' && !SECRET.has(name) && !name.startsWith('$')) values[name] = value
      }
      return { message: NOT_SENT, values }
    }
  }
}
