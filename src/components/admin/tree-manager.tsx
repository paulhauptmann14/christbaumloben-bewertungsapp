'use client'

import { useState } from 'react'
import {
  addTreeAction,
  confirmPhotoAction,
  createPhotoUploadAction,
  deletePhotoAction,
  deleteTreeAction,
  moveTreeAction,
  updateTreeAction,
} from '@/app/runde/[code]/admin/actions'
import { RowActions } from '@/components/admin/row-actions'
import { TreeForm, type TreeRowData } from '@/components/admin/tree-form'
import { TreePhoto } from '@/components/tree-photo'
import { TreePhotoGallery } from '@/components/tree-photo-gallery'
import { TreeRing } from '@/components/tree-ring'
import { InfoPopover } from '@/components/info-popover'
import { marginNote } from '@/components/styles'
import { treeFacts } from '@/lib/runde/display'
import { photoCountLabel, TREE_LOCK_HINT, TREE_REORDER_INFO, TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'
import { cn } from '@/lib/utils'

function TreeRow({
  code,
  tree,
  isFirst,
  isLast,
  locked,
  canAddPhotos,
}: {
  code: string
  tree: TreeRowData
  isFirst: boolean
  isLast: boolean
  locked: boolean
  canAddPhotos: boolean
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
          {/* Guests add photos, too: the organizer sees how many there are without opening the tree */}
          {!!tree.gallery?.count && <p className="truncate text-sm text-muted-foreground">{photoCountLabel(tree.gallery.count)}</p>}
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
        <div className="mt-3 grid grid-cols-1 gap-6 pb-2">
          <TreePhotoGallery
            label="Fotos"
            treeName={tree.name}
            gallery={tree.gallery ?? { count: 0, photos: [] }}
            canAdd={canAddPhotos}
            upload={{
              create: () => createPhotoUploadAction(code, tree.id),
              confirm: (path) => confirmPhotoAction(code, tree.id, path),
            }}
            remove={(photoId) => deletePhotoAction(code, photoId)}
            className="max-w-md"
          />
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
  canAddPhotos = canAdd,
}: {
  code: string
  trees: TreeRowData[]
  locked: boolean
  /** false once the round is finished: no new trees, the form gives way to a hint */
  canAdd?: boolean
  /** false once the round is finished: photos can still be deleted, but not added */
  canAddPhotos?: boolean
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
              canAddPhotos={canAddPhotos}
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
