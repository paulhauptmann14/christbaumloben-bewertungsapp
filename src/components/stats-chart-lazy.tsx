'use client'

import dynamic from 'next/dynamic'

// Recharts is only needed on the finished results page: loaded on demand, in the browser only (the charts
// measure their box). The text summary around each chart is rendered by the server, so nothing is lost before.
export const StatsChart = dynamic(() => import('@/components/stats-charts').then((m) => m.StatsChart), { ssr: false })
