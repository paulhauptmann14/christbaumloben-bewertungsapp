import { deleteE2eRounds } from './supabase'

/** Safety net: a crashed run must not leave test rounds or photos in the real project. */
export default async function globalTeardown() {
  await deleteE2eRounds()
}
