import { RETENTION_DAYS } from '@/lib/runde/retention'

// As long as a round can exist at most: nobody has to sign in again in the middle of it
/** How long a host stays signed in after entering the PIN (signed cookie, nothing stored). */
export const ADMIN_SESSION_DAYS = RETENTION_DAYS
/** How long a guest's session (cookie + `session` row) stays valid after joining or rejoining. */
export const GUEST_SESSION_DAYS = RETENTION_DAYS
