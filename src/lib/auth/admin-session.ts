import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSessionSecret } from '@/lib/env'
import { signAdminToken, verifyAdminToken } from './admin-token'
import { ADMIN_SESSION_DAYS } from './session-lifetimes'

const cookieName = (code: string) => `cb_a_${code}`

export async function setAdminCookie(code: string, roundId: string): Promise<void> {
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_DAYS * 86_400_000)
  const store = await cookies()
  store.set(cookieName(code), signAdminToken(roundId, expiresAt, getSessionSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
}

export async function isAdmin(round: { id: string; code: string }): Promise<boolean> {
  const token = (await cookies()).get(cookieName(round.code))?.value
  if (!token) return false
  return verifyAdminToken(token, getSessionSecret())?.roundId === round.id
}

export async function requireAdmin(round: { id: string; code: string }): Promise<void> {
  if (!(await isAdmin(round))) redirect(`/manage?code=${round.code}`)
}

export async function clearAdminCookie(code: string): Promise<void> {
  ;(await cookies()).delete(cookieName(code))
}
