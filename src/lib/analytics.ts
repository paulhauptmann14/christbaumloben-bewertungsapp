/**
 * Replaces the round code and a rejoin token in analytics URLs – both grant access (to the round, to a
 * guest's seat) and don't belong in third-party stats.
 */
export function redactRoundCode(href: string): string {
  const url = new URL(href)
  url.pathname = url.pathname
    .replace(/^\/runde\/[^/]+/, '/runde/[code]')
    .replace(/^(\/runde\/\[code\]\/rejoin)\/[^/]+/, '$1/[token]')
  if (url.searchParams.has('code')) url.searchParams.set('code', '[code]')
  return url.toString()
}
