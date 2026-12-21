import { TreePhoto } from '@/components/tree-photo'
import { TreeRing } from '@/components/tree-ring'
import { GuardedLink } from '@/components/unsaved-guard'
import { cn } from '@/lib/utils'
import { isDone, RING_STATE_TEXT, type RingState } from '@/lib/runde/progress'
import type { TreeListItem } from '@/server/participant-view'

// Speaks to the guest; the organizer's list says "eigener Baum"
const stateText = (state: RingState) => (state === 'own' ? 'dein Baum' : RING_STATE_TEXT[state])

type ListProps = { items: TreeListItem[]; currentPosition?: number; savedPosition?: number }

/**
 * The number in the tree ring is hidden from screen readers:
 * name it in front of a tree name.
 */
function numberPrefix(item: TreeListItem): string {
  const number = `Baum #${item.position}`
  return item.title === number ? '' : `${number}: `
}

export function TreeList({ items, currentPosition, savedPosition }: ListProps) {
  return (
    <ol className="grid grid-cols-1 border-t border-border">
      {items.map((item) => (
        <li key={item.position} className="border-b border-border">
          <GuardedLink
            href={item.href}
            aria-current={item.position === currentPosition ? 'page' : undefined}
            className="group -mx-2 flex min-h-[4.5rem] items-center gap-4 rounded-lg px-2 py-2 outline-none transition-colors duration-100 hover:bg-card active:bg-secondary focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-card"
          >
            <TreeRing
              seed={item.position}
              state={item.state}
              size={52}
              animation={item.position === savedPosition ? 'draw' : undefined}
            >
              <span className="font-display text-lg font-medium">{item.position}</span>
            </TreeRing>
            {/* The name sits right beside it: no alt text, or it would be read twice */}
            <TreePhoto url={item.photoUrl} alt="" variant="thumb" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-[17px] font-medium">
                {numberPrefix(item) && <span className="sr-only">{numberPrefix(item)}</span>}
                {item.title}
              </span>
              {item.facts && <span className="block truncate text-sm text-muted-foreground">{item.facts}</span>}
              {item.description && <span className="block truncate text-sm text-muted-foreground">{item.description}</span>}
            </span>
            <span
              className={cn(
                'shrink-0 text-xs',
                isDone(item.state) ? 'text-muted-foreground' : 'font-medium text-foreground',
              )}
            >
              {stateText(item.state)}
            </span>
          </GuardedLink>
        </li>
      ))}
    </ol>
  )
}

/** Mobile on the rating page: all trees as rings to jump between. */
export function TreeRingStrip({ items, currentPosition, savedPosition }: ListProps) {
  return (
    <nav aria-label="Bäume" className="-mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 py-1 lg:hidden">
      {items.map((item) => (
        <GuardedLink
          key={item.position}
          href={item.href}
          aria-current={item.position === currentPosition ? 'page' : undefined}
          aria-label={`${numberPrefix(item)}${item.title}, ${stateText(item.state)}`}
          className="grid size-12 shrink-0 place-items-center rounded-full outline-none transition-transform duration-100 ease-out active:scale-90 focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-card"
        >
          <TreeRing
            seed={item.position}
            state={item.state}
            size={40}
            animation={item.position === savedPosition ? 'draw' : undefined}
          >
            <span className="font-display text-sm font-medium">{item.position}</span>
          </TreeRing>
        </GuardedLink>
      ))}
    </nav>
  )
}
