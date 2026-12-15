import { STRUCTURE_LOCK_HINT } from '@/lib/runde/rules'

export class StructureLockedError extends Error {
  constructor() {
    super(STRUCTURE_LOCK_HINT)
    this.name = 'StructureLockedError'
  }
}
