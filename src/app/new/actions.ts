'use server'

import { redirect } from 'next/navigation'
import { getSupabase } from '@/db/supabase'
import { setAdminCookie } from '@/lib/auth/admin-session'
import type { ActionState } from '@/lib/action-state'
import { createRoundSchema, formValue, invalid } from '@/lib/validation'
import { createRound } from '@/server/rounds'

export async function createRoundAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = {
    name: formValue(formData, 'name'),
    description: formValue(formData, 'description'),
    preset: formValue(formData, 'preset'),
    pin: formValue(formData, 'pin'),
  }
  const parsed = createRoundSchema.safeParse(raw)
  if (!parsed.success) {
    return invalid(parsed.error, {
      name: raw.name,
      description: raw.description,
      preset: raw.preset,
    })
  }
  const round = await createRound(getSupabase(), parsed.data)
  await setAdminCookie(round.code, round.id)
  redirect(`/runde/${round.code}/admin`)
}
