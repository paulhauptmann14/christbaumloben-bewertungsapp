-- The organizer sets how much each main criterion counts: 1×, 2× or 3× (CRITERION_WEIGHTS in
-- src/lib/runde/rules.ts; src/server/sql/criterion-weights.test.ts checks both agree). Default stays 1.
-- Additive: every existing weight is 1.
alter table rating_criteria
  add constraint rating_criteria_weight_check check (weight between 1 and 3);
