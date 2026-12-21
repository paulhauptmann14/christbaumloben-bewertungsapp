'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'
import dynamic from 'next/dynamic'

// Recharts is only needed on the finished results page: loaded on demand, in the browser only (the charts
// measure their box). The text summary around each chart is rendered by the server, so nothing is lost before.
const Chart = dynamic(() => import('@/components/stats-charts').then((m) => m.StatsChart), { ssr: false })

/** Loads the library (110 KB) when the chart comes near the screen; the caller reserves the height. */
export function StatsChart(props: ComponentProps<typeof Chart>) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true)
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  // The empty box keeps a pixel of height, or it would never count as visible
  return near ? <Chart {...props} /> : <div ref={ref} className="h-px" />
}
