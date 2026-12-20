import { PHOTO_LIMIT_HINT, STRUCTURE_LOCK_HINT, TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'

export class StructureLockedError extends Error {
  constructor() {
    super(STRUCTURE_LOCK_HINT)
    this.name = 'StructureLockedError'
  }
}

/** add_tree on a finished round */
export class RoundFinishedError extends Error {
  constructor() {
    super(TREE_ROUND_FINISHED_HINT)
    this.name = 'RoundFinishedError'
  }
}

/** add_tree_photo on a tree that already has LIMITS.treePhotos photos */
export class PhotoLimitError extends Error {
  constructor() {
    super(PHOTO_LIMIT_HINT)
    this.name = 'PhotoLimitError'
  }
}

/** add_tree_photo on a tree that is not (or no longer) in the round */
export class TreeGoneError extends Error {
  constructor() {
    super('Tree not found')
    this.name = 'TreeGoneError'
  }
}
