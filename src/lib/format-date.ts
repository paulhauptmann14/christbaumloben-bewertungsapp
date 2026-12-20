const dateFormat = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Berlin',
})

/** "13. November 2026" in German time – the server may run in UTC (Vercel) or without a TZ (Docker). */
export function formatDate(date: Date): string {
  return dateFormat.format(date)
}

const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })

/** "21:05" in German time – for times of the evening (statistics). */
export function formatTime(date: Date | number): string {
  return timeFormat.format(date)
}
