'use client'

import { useState } from 'react'
import { addTreeAction, deleteTreeAction, moveTreeAction, updateTreeAction } from '@/app/runde/[code]/admin/actions'
import { RowActions } from '@/components/admin/row-actions'
import { TreeForm, type TreeRowData } from '@/components/admin/tree-form'
import { TreePhoto } from '@/components/tree-photo'
import { TreeRing } from '@/components/tree-ring'
import { InfoPopover } from '@/components/info-popover'
import { marginNote } from '@/components/styles'
import { treeFacts } from '@/lib/runde/display'
import { TREE_LOCK_HINT, TREE_REORDER_INFO, TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

function TreeRow({
  code,
  tree,
  isFirst,
  isLast,
  locked,
}: {
  code: string
  tree: TreeRowData
  isFirst: boolean
  isLast: boolean
  locked: boolean
}) {
  const [editing, setEditing] = useState(false)

  return (
    <li className="border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <TreeRing seed={tree.position} size={48}>
          <span className="font-display text-lg">{tree.position}</span>
        </TreeRing>
        <TreePhoto url={tree.photoUrl} alt="" variant="thumb" />
        <div className="min-w-40 flex-1">
          <p className="truncate font-medium">{tree.name}</p>
          {treeFacts(tree) && <p className="truncate text-sm text-muted-foreground">{treeFacts(tree)}</p>}
          {tree.description && <p className="truncate text-sm text-muted-foreground">{tree.description}</p>}
        </div>
        <RowActions
          label={`Baum #${tree.position}`}
          moveUp={moveTreeAction.bind(null, code, tree.id, 'up')}
          moveDown={moveTreeAction.bind(null, code, tree.id, 'down')}
          upDisabled={isFirst}
          downDisabled={isLast}
          editLabel={`Baum #${tree.position} bearbeiten`}
          editing={editing}
          onToggleEdit={() => setEditing((v) => !v)}
          remove={{
            action: deleteTreeAction.bind(null, code, tree.id),
            disabled: locked,
            label: `Baum #${tree.position} löschen`,
            title: `Baum #${tree.position} löschen?`,
            description:
              'Alle Bewertungen dieses Baums werden ebenfalls gelöscht. Die folgenden Bäume rücken eine Nummer nach vorn.',
            confirmLabel: 'Löschen',
          }}
        />
      </div>
      {editing && (
        <div className="mt-3 pb-2">
          <TreeForm
            code={code}
            action={updateTreeAction.bind(null, code, tree.id)}
            initial={tree}
            submitLabel="Speichern"
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </li>
  )
}

export function TreeManager({
  code,
  trees,
  locked,
  canAdd = true,
}: {
  code: string
  trees: TreeRowData[]
  locked: boolean
  /** false once the round is finished: no new trees, the form gives way to a hint */
  canAdd?: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-8">
      {locked && (
        <div className="flex items-start gap-1">
          <p className={cn(marginNote, 'flex-1 self-center')}>{TREE_LOCK_HINT}</p>
          <InfoPopover label="Umsortieren oder falschen Baum bewertet?">{TREE_REORDER_INFO}</InfoPopover>
        </div>
      )}
      {trees.length === 0 ? (
        <p className="text-muted-foreground">
          {canAdd ? 'Noch keine Bäume. Füg den ersten hinzu oder trag sie unterwegs ein.' : 'Es wurden keine Bäume eingetragen.'}
        </p>
      ) : (
        <ol className="grid grid-cols-1 border-t border-border">
          {trees.map((tree, i) => (
            <TreeRow
              key={tree.id}
              code={code}
              tree={tree}
              isFirst={i === 0}
              isLast={i === trees.length - 1}
              locked={locked}
            />
          ))}
        </ol>
      )}
      {canAdd ? (
        <section aria-labelledby="add-tree-heading">
          <h2 id="add-tree-heading" className="mb-4 font-display text-xl font-medium">
            Baum #{trees.length + 1} hinzufügen
          </h2>
          <TreeForm code={code} action={addTreeAction.bind(null, code)} submitLabel="Baum hinzufügen" />
        </section>
      ) : (
        <p className={marginNote}>{TREE_ROUND_FINISHED_HINT}</p>
      )}
    </div>
  )
}
