import type { ReactNode } from 'react'
import Link from 'next/link'
import { TreePine } from 'lucide-react'
import { AdminNav } from '@/components/admin/admin-nav'
import { RoundCode } from '@/components/round-code'
import { RoundDescription } from '@/components/round-description'
import { buttonVariants } from '@/components/ui/button'
import { requireAdmin } from '@/lib/auth/admin-session'
import { requireRound } from '@/lib/data'
import { SITE_FRAME_CLASSES } from '@/lib/site-frame'
import { STATUS_LABELS } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ code: string }>
}) {
  const { code } = await params
  const round = await requireRound(code, '/admin')
  await requireAdmin(round)

  return (
    <main
      className={cn(
        // Printing (Druckansicht): only the page itself, full width
        'mx-auto w-full pt-4 pb-24 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-x-12 lg:pt-8 print:block print:max-w-none print:p-0',
        SITE_FRAME_CLASSES.admin,
      )}
    >
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 lg:col-span-2 lg:mb-10 print:hidden">
        <div className="min-w-0">
          <RoundCode code={round.code} />
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-display text-3xl leading-tight md:text-4xl">{round.name}</h1>
            <span className="rounded-md bg-card px-2 py-0.5 text-xs font-medium">
              {STATUS_LABELS[round.status]}
            </span>
          </div>
          <RoundDescription text={round.description} className="mt-1 text-sm" />
        </div>
        {/* The host can enter the round at any time – join, rate or view results */}
        <Link
          href={`/runde/${round.code}`}
          className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'h-12 w-full gap-2 sm:w-auto')}
        >
          <TreePine className="size-4" aria-hidden />
          Zur Runde
        </Link>
      </header>
      <AdminNav code={round.code} />
      <section className="min-w-0">{children}</section>
    </main>
  )
}
