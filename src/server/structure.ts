import { STRUCTURE_LOCK_HINT, TREE_ROUND_FINISHED_HINT } from '@/lib/runde/rules'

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
