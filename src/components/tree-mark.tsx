import { TREE_MARK_ROOT, treeMarkPartAttributes, treeMarkParts } from '@/lib/tree-mark'
import { cn } from '@/lib/utils'

/**
 * The logo – a fir with its candlelight star – inline in the text color (e.g. `text-fir`), the star in gold.
 * Decorative: the surrounding link or heading carries the name.
 */
export function TreeMark({ className }: { className?: string }) {
  return (
    <svg {...TREE_MARK_ROOT} aria-hidden focusable="false" className={className}>
      {treeMarkParts().map((part, i) => (
        <path
          key={i}
          {...treeMarkPartAttributes(part)}
          style={part.kind === 'fill' && part.accent ? { color: 'var(--gold)' } : undefined}
        />
      ))}
    </svg>
  )
}

/**
 * A large, faint fir in the page corner – the quiet backdrop of the start of every page.
 * Phone: cropped at the top right of the sheet. Laptop: larger and cropped at the right edge of the screen.
 */
export function CornerTree() {
  const faint = 'pointer-events-none text-fir opacity-[0.07] dark:opacity-[0.1]'
  return (
    <>
      <TreeMark className={cn(faint, 'absolute -top-6 -right-16 size-52 lg:hidden')} />
      <TreeMark className={cn(faint, 'fixed top-24 -right-24 hidden size-[22rem] lg:block')} />
    </>
  )
}
