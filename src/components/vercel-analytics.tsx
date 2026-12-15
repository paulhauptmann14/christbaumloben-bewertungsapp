'use client'

import { Analytics } from '@vercel/analytics/next'
import { redactRoundCode } from '@/lib/analytics'

export function VercelAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: redactRoundCode(event.url) })} />
}
