'use server'

import { redirect } from 'next/navigation'
import type { ActionState } from '@/lib/action-state'
import { getRound } from '@/lib/data'
import { normalizeCode } from '@/lib/runde/code'
import { formValue } from '@/lib/validation'

export async function goToRoundAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = formValue(formData, 'code')
  const code = normalizeCode(raw)
  if (!code) return { fieldErrors: { code: ['Der Code hat 6 Zeichen, z. B. 7KX92P.'] }, values: { code: raw } }
  const round = await getRound(code)
  if (!round) return { fieldErrors: { code: ['Zu diesem Code gibt es keine Runde.'] }, values: { code: raw } }
  redirect(`/runde/${round.code}`)
}
