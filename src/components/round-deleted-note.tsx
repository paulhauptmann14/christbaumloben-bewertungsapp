import { OneTimeNote } from './one-time-note'

/** "Runde gelöscht." on the home page after deleteRoundAction redirected to '/?deleted=1'. */
export function RoundDeletedNote({ className }: { className?: string }) {
  return (
    <OneTimeNote param="deleted" className={className}>
      Runde gelöscht.
    </OneTimeNote>
  )
}
