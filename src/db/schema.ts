import {
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
// Relative imports: drizzle-kit loads this file without the '@/' alias
import { SCALE_KEYS } from '../lib/runde/presets'
import { TREE_SPECIES } from '../lib/runde/species'
import { STATUS_KEYS } from '../lib/runde/rules'

const timestamptz = (name: string) => timestamp(name, { withTimezone: true })

export const roundStatus = pgEnum('round_status', STATUS_KEYS)
export const ratingScale = pgEnum('rating_scale', SCALE_KEYS)
export const treeSpecies = pgEnum('tree_species', TREE_SPECIES)

// Postgres creates no index for a foreign key: every FK column leads an index (checked in schema.test.ts),
// otherwise each lookup by parent and each cascading delete scans the whole child table.

export const rounds = pgTable(
  'round',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    /** Optional note from the host, shown under the name wherever it appears (not in the share image) */
    description: text('description'),
    status: roundStatus('status').notNull().default('setup'),
    scale: ratingScale('scale').notNull().default('five'),
    adminPinHash: text('admin_pin_hash').notNull(),
    pinFailedAttempts: integer('pin_failed_attempts').notNull().default(0),
    pinLockedUntil: timestamptz('pin_locked_until'),
    /** Lockouts since the last successful login – each one lasts twice as long (lockMinutes) */
    pinLockCount: integer('pin_lock_count').notNull().default(0),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
  },
  // purgeExpired deletes by age
  (t) => [index('round_created_at_idx').on(t.createdAt)],
).enableRLS()

export const trees = pgTable(
  'tree',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roundId: uuid('round_id')
      .notNull()
      .references(() => rounds.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    species: treeSpecies('species'),
    /** 30–600 cm, checked by the input schema */
    heightCm: smallint('height_cm'),
    /** Optional free text about the tree, e.g. "Nur Strohsterne" */
    description: text('description'),
    /** Path in the photo bucket (photos come with a later task) */
    photoPath: text('photo_path'),
  },
  (t) => [unique('tree_round_position_uq').on(t.roundId, t.position)],
).enableRLS()

export const participants = pgTable(
  'participant',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roundId: uuid('round_id')
      .notNull()
      .references(() => rounds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    /** Part of the rejoin link's signature; raising it ("Link sperren") invalidates older links */
    rejoinVersion: integer('rejoin_version').notNull().default(0),
  },
  // Guest lists are shown in joining order
  (t) => [index('participant_round_id_idx').on(t.roundId, t.createdAt)],
).enableRLS()

export const sessions = pgTable(
  'session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => participants.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
  },
  (t) => [
    index('session_participant_id_idx').on(t.participantId),
    // purgeExpired deletes expired sessions daily – without it every run reads the whole table
    index('session_expires_at_idx').on(t.expiresAt),
  ],
).enableRLS()

export const ratingCriteria = pgTable(
  'rating_criteria',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roundId: uuid('round_id')
      .notNull()
      .references(() => rounds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    scaleMin: integer('scale_min').notNull().default(1),
    scaleMax: integer('scale_max').notNull().default(5),
    weight: smallint('weight').notNull().default(1),
    position: integer('position').notNull(),
  },
  // Not unique: criteria are renumbered one by one (see renumber in src/server/criteria.ts)
  (t) => [index('rating_criteria_round_id_idx').on(t.roundId, t.position)],
).enableRLS()

export const ratings = pgTable(
  'rating',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => participants.id, { onDelete: 'cascade' }),
    treeId: uuid('tree_id')
      .notNull()
      .references(() => trees.id, { onDelete: 'cascade' }),
    praise: text('praise'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('rating_participant_tree_uq').on(t.participantId, t.treeId),
    // Results and praise join a round's trees to their ratings
    index('rating_tree_id_idx').on(t.treeId),
  ],
).enableRLS()

export const ratingValues = pgTable(
  'rating_value',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ratingId: uuid('rating_id')
      .notNull()
      .references(() => ratings.id, { onDelete: 'cascade' }),
    criterionId: uuid('criterion_id')
      .notNull()
      .references(() => ratingCriteria.id, { onDelete: 'cascade' }),
    value: smallint('value').notNull(),
  },
  (t) => [
    unique('rating_value_rating_criterion_uq').on(t.ratingId, t.criterionId),
    index('rating_value_criterion_id_idx').on(t.criterionId),
  ],
).enableRLS()
