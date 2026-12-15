-- Christbaumloben: schema and transactional RPC functions.
--
-- Access model: the browser never talks to the database. Only the server, with the Supabase secret
-- key (role service_role), reads and writes. Every table has RLS on and NO policies, anon and
-- authenticated have no privileges at all. Everything that needs a transaction or a row lock is a
-- plpgsql function, called with supabase.rpc(...).
--
-- Conventions for the RPC functions (supabase-js side, Task 4):
--   * Parameters are p_-prefixed, named like in the signatures below (rpc('save_rating', { p_round_id, ... })).
--   * Functions that return several fields return jsonb with camelCase keys. Timestamps inside jsonb
--     are ISO 8601 strings (new Date(...) parses them).
--   * Functions that return a table row return the row type (create_round -> round, add_tree -> tree,
--     add_criterion -> rating_criteria). Those objects keep the snake_case COLUMN names. A "no row" result
--     (create_round on a code collision) arrives as null OR as an object whose columns are all null:
--     check `data?.id`, not `data`.
--   * Business "no" answers are return values ({ ok:false, reason }, false, null). Only locked structure
--     is an exception: `raise exception 'structure_locked'` (SQLSTATE P0001, error.message = 'structure_locked').
--   * Locks (same as the former Drizzle code): save_rating FOR SHARE on the round row; tree/criteria
--     changes and claim_pin_attempt FOR NO KEY UPDATE; set_round_status and apply_preset FOR UPDATE.
--   * Not exposed: assert_structure_editable (internal helper, no grants).
--   * Simple reads/writes (rename, update tree fields, participants, sessions, selects) go through
--     supabase.from(...) directly.

-- ---------------------------------------------------------------------------------------------
-- Types and tables
-- ---------------------------------------------------------------------------------------------

create type round_status as enum ('setup', 'active', 'finished');
create type tree_species as enum ('nordmann', 'fichte', 'blaufichte', 'nobilis', 'kiefer', 'douglasie', 'kuenstlich', 'andere');

create table round (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  -- Optional note from the organizer, shown under the name
  description text,
  status round_status not null default 'setup',
  admin_pin_hash text not null,
  pin_failed_attempts integer not null default 0,
  pin_locked_until timestamptz,
  -- Lockouts since the last successful login; each lasts twice as long (see claim_pin_attempt)
  pin_lock_count integer not null default 0,
  created_at timestamptz not null default now()
);
-- purge_expired deletes by age
create index round_created_at_idx on round (created_at);

create table tree (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references round (id) on delete cascade,
  position integer not null,
  name text not null,
  species tree_species,
  height_cm smallint check (height_cm between 30 and 600),
  description text,
  -- Path in the bucket tree-photos
  photo_path text,
  constraint tree_round_position_uq unique (round_id, position)
);

create table participant (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references round (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  -- Part of the rejoin link's signature; raising it invalidates older links
  rejoin_version integer not null default 0
);
create index participant_round_id_idx on participant (round_id, created_at);

create table session (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participant (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index session_participant_id_idx on session (participant_id);
create index session_expires_at_idx on session (expires_at);

create table rating_criteria (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references round (id) on delete cascade,
  name text not null,
  weight smallint not null default 1,
  position integer not null
);
-- Not unique: criteria are renumbered with a single UPDATE
create index rating_criteria_round_id_idx on rating_criteria (round_id, position);

create table rating (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participant (id) on delete cascade,
  tree_id uuid not null references tree (id) on delete cascade,
  praise text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rating_participant_tree_uq unique (participant_id, tree_id)
);
create index rating_tree_id_idx on rating (tree_id);

create table rating_value (
  id uuid primary key default gen_random_uuid(),
  rating_id uuid not null references rating (id) on delete cascade,
  criterion_id uuid not null references rating_criteria (id) on delete cascade,
  value smallint not null check (value between 1 and 5),
  constraint rating_value_rating_criterion_uq unique (rating_id, criterion_id)
);
create index rating_value_criterion_id_idx on rating_value (criterion_id);

alter table round enable row level security;
alter table tree enable row level security;
alter table participant enable row level security;
alter table session enable row level security;
alter table rating_criteria enable row level security;
alter table rating enable row level security;
alter table rating_value enable row level security;

revoke all on table round, tree, participant, session, rating_criteria, rating, rating_value from public, anon, authenticated;
grant all on table round, tree, participant, session, rating_criteria, rating, rating_value to service_role;

-- ---------------------------------------------------------------------------------------------
-- Internal helper
-- ---------------------------------------------------------------------------------------------

-- Locks the round row FOR NO KEY UPDATE (guests joining are not blocked, a rating being saved is
-- waited for) and raises structure_locked unless the round is in setup. Call inside the changing function.
create function assert_structure_editable(p_round_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_status round_status;
begin
  select status into v_status from round where id = p_round_id for no key update;
  if v_status is distinct from 'setup' then
    raise exception 'structure_locked' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function assert_structure_editable(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Rounds
-- ---------------------------------------------------------------------------------------------

-- Round plus its criteria (p_criteria: [{name, weight}, ...], positions 1..n). Returns null when the code
-- is taken (the caller retries with a new code, up to 5 times).
create function create_round(p_code text, p_name text, p_description text, p_pin_hash text, p_criteria jsonb)
returns round
language plpgsql security definer set search_path = public as $$
declare
  v_round round;
begin
  insert into round (code, name, description, admin_pin_hash)
  values (p_code, p_name, p_description, p_pin_hash)
  on conflict (code) do nothing
  returning * into v_round;
  if v_round.id is null then
    return null;
  end if;

  insert into rating_criteria (round_id, name, weight, position)
  select v_round.id, e.item ->> 'name', coalesce((e.item ->> 'weight')::smallint, 1), e.ord::int
  from jsonb_array_elements(coalesce(p_criteria, '[]'::jsonb)) with ordinality as e(item, ord);

  return v_round;
end;
$$;
revoke execute on function create_round(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function create_round(text, text, text, text, jsonb) to service_role;

-- Takes one of 5 checks of the current lock window; the attempt that takes the last one sets the lock
-- right away (before its PIN is checked; reset_pin_attempts lifts it after a correct PIN).
-- Lock duration like lockMinutes(): 10, 20, 40 ... minutes, at most 24 h.
-- Returns null (unknown round) | {claimed:false, lockedUntil} | {claimed:true, locksUntil: null | timestamp}
create function claim_pin_attempt(p_round_id uuid, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r round;
  v_attempts int;
  v_lock_count int;
  v_locks_until timestamptz;
begin
  select * into r from round where id = p_round_id for no key update;
  if not found then
    return null;
  end if;
  if r.pin_locked_until is not null and r.pin_locked_until > p_now then
    return jsonb_build_object('claimed', false, 'lockedUntil', r.pin_locked_until);
  end if;

  v_attempts := r.pin_failed_attempts + 1;
  if v_attempts < 5 then
    update round set pin_failed_attempts = v_attempts where id = p_round_id;
    return jsonb_build_object('claimed', true, 'locksUntil', null);
  end if;

  v_lock_count := r.pin_lock_count + 1;
  v_locks_until := p_now + make_interval(mins => least(10 * power(2, least(v_lock_count - 1, 20)), 24 * 60)::int);
  update round
  set pin_failed_attempts = 0, pin_lock_count = v_lock_count, pin_locked_until = v_locks_until
  where id = p_round_id;
  return jsonb_build_object('claimed', true, 'locksUntil', v_locks_until);
end;
$$;
revoke execute on function claim_pin_attempt(uuid, timestamptz) from public, anon, authenticated;
grant execute on function claim_pin_attempt(uuid, timestamptz) to service_role;

-- After a correct PIN: attempts, lock and lock count back to zero.
create function reset_pin_attempts(p_round_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update round set pin_failed_attempts = 0, pin_locked_until = null, pin_lock_count = 0 where id = p_round_id;
end;
$$;
revoke execute on function reset_pin_attempts(uuid) from public, anon, authenticated;
grant execute on function reset_pin_attempts(uuid) to service_role;

-- Status change with the rules of canTransition (src/lib/runde/rules.ts). Returns {ok:true} | {ok:false, reason}.
-- FOR UPDATE: waits for ratings being saved (FOR SHARE) and blocks new ones until committed.
create function set_round_status(p_round_id uuid, p_to round_status) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_from round_status;
begin
  select status into v_from from round where id = p_round_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'Runde nicht gefunden.');
  end if;

  if not (
    (v_from = 'setup' and p_to = 'active')
    or (v_from = 'active' and p_to in ('setup', 'finished'))
    or (v_from = 'finished' and p_to = 'active')
  ) then
    return jsonb_build_object('ok', false, 'reason', 'Dieser Statuswechsel ist nicht möglich.');
  end if;
  if p_to = 'active' and not exists (select 1 from tree where round_id = p_round_id) then
    return jsonb_build_object('ok', false, 'reason', 'Füg zuerst mindestens einen Baum hinzu.');
  end if;
  if p_to = 'active' and not exists (select 1 from rating_criteria where round_id = p_round_id) then
    return jsonb_build_object('ok', false, 'reason', 'Leg zuerst mindestens ein Bewertungskriterium an.');
  end if;

  update round set status = p_to where id = p_round_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function set_round_status(uuid, round_status) from public, anon, authenticated;
grant execute on function set_round_status(uuid, round_status) to service_role;

-- Deletes rounds older than 90 days (RETENTION_DAYS; trees, guests, sessions, ratings follow via cascade)
-- and expired sessions. Returns {rounds, sessions, photoPaths}: photoPaths are the photo_path values of the
-- deleted rounds' trees, so the caller can remove the objects from Storage.
create function purge_expired(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff timestamptz := p_now - interval '90 days';
  v_paths text[];
  v_rounds int;
  v_sessions int;
begin
  select coalesce(array_agg(t.photo_path), '{}') into v_paths
  from tree t join round r on r.id = t.round_id
  where r.created_at <= v_cutoff and t.photo_path is not null;

  delete from round where created_at <= v_cutoff;
  get diagnostics v_rounds = row_count;
  delete from session where expires_at < p_now;
  get diagnostics v_sessions = row_count;

  return jsonb_build_object('rounds', v_rounds, 'sessions', v_sessions, 'photoPaths', to_jsonb(v_paths));
end;
$$;
revoke execute on function purge_expired(timestamptz) from public, anon, authenticated;
grant execute on function purge_expired(timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Ratings
-- ---------------------------------------------------------------------------------------------

-- A guest saves the rating for the tree shown as number p_shown_position. p_values: {criterionId: 1..5}
-- and must cover every current criterion of the round (values of other criteria are ignored).
-- Round row FOR SHARE: a status change (FOR UPDATE) or reorder (FOR NO KEY UPDATE) either commits first and
-- is seen here, or waits until this rating is committed. Guests saving at the same time don't block each other.
-- Returns {ok:true, position, total} | {ok:false, reason: paused|finished|tree_gone|moved|incomplete}
create function save_rating(
  p_round_id uuid,
  p_participant_id uuid,
  p_tree_id uuid,
  p_shown_position int,
  p_praise text,
  p_values jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_status round_status;
  v_position int;
  v_total int;
  v_rating_id uuid;
begin
  select status into v_status from round where id = p_round_id for share;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'tree_gone');
  end if;
  if v_status = 'finished' then
    return jsonb_build_object('ok', false, 'reason', 'finished');
  end if;
  if v_status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'paused');
  end if;

  if not exists (select 1 from participant where id = p_participant_id and round_id = p_round_id) then
    return jsonb_build_object('ok', false, 'reason', 'tree_gone');
  end if;

  -- A statement of its own after the lock: under READ COMMITTED it sees what a reorder committed meanwhile
  select position into v_position from tree where id = p_tree_id and round_id = p_round_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'tree_gone');
  end if;
  -- Reordered since the page was rendered: the card in front of the guest is another tree
  if v_position <> p_shown_position then
    return jsonb_build_object('ok', false, 'reason', 'moved');
  end if;

  -- Every current criterion needs a whole number 1..5
  if exists (
    select 1
    from rating_criteria c
    cross join lateral (
      select case when jsonb_typeof(p_values -> c.id::text) = 'number' then (p_values ->> c.id::text)::numeric end as n
    ) v
    where c.round_id = p_round_id and (v.n is null or v.n not between 1 and 5 or v.n <> trunc(v.n))
  ) then
    return jsonb_build_object('ok', false, 'reason', 'incomplete');
  end if;

  insert into rating (participant_id, tree_id, praise)
  values (p_participant_id, p_tree_id, p_praise)
  on conflict (participant_id, tree_id) do update set praise = excluded.praise, updated_at = now()
  returning id into v_rating_id;

  delete from rating_value where rating_id = v_rating_id;
  insert into rating_value (rating_id, criterion_id, value)
  select v_rating_id, c.id, (p_values ->> c.id::text)::numeric::smallint
  from rating_criteria c
  where c.round_id = p_round_id;

  select count(*)::int into v_total from tree where round_id = p_round_id;
  return jsonb_build_object('ok', true, 'position', v_position, 'total', v_total);
end;
$$;
revoke execute on function save_rating(uuid, uuid, uuid, int, text, jsonb) from public, anon, authenticated;
grant execute on function save_rating(uuid, uuid, uuid, int, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Trees
-- ---------------------------------------------------------------------------------------------

-- p_fields: {name, species?, heightCm?, description?, photoPath?}. Appended as the last position, any status.
create function add_tree(p_round_id uuid, p_fields jsonb) returns tree
language plpgsql security definer set search_path = public as $$
declare
  v_tree tree;
begin
  -- Serializes with other tree changes of this round (they all renumber or append positions)
  perform 1 from round where id = p_round_id for no key update;
  insert into tree (round_id, position, name, species, height_cm, description, photo_path)
  values (
    p_round_id,
    coalesce((select max(position) from tree where round_id = p_round_id), 0) + 1,
    p_fields ->> 'name',
    nullif(p_fields ->> 'species', '')::tree_species,
    nullif(p_fields ->> 'heightCm', '')::smallint,
    p_fields ->> 'description',
    p_fields ->> 'photoPath'
  )
  returning * into v_tree;
  return v_tree;
end;
$$;
revoke execute on function add_tree(uuid, jsonb) from public, anon, authenticated;
grant execute on function add_tree(uuid, jsonb) to service_role;

-- Swaps the tree with its neighbour ('up' = lower number). Allowed in every status: ratings follow the
-- tree id. Returns false when nothing moved (edge, unknown tree, bad direction).
create function move_tree(p_round_id uuid, p_tree_id uuid, p_direction text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_pos int;
  v_other_id uuid;
  v_other_pos int;
begin
  perform 1 from round where id = p_round_id for no key update;
  if p_direction not in ('up', 'down') then
    return false;
  end if;
  select position into v_pos from tree where id = p_tree_id and round_id = p_round_id;
  if not found then
    return false;
  end if;
  select id, position into v_other_id, v_other_pos
  from tree
  where round_id = p_round_id and position = case when p_direction = 'up' then v_pos - 1 else v_pos + 1 end;
  if not found then
    return false;
  end if;

  -- Through a negative value so UNIQUE(round_id, position) is never violated in between
  update tree set position = -v_pos where id = p_tree_id;
  update tree set position = v_pos where id = v_other_id;
  update tree set position = v_other_pos where id = p_tree_id;
  return true;
end;
$$;
revoke execute on function move_tree(uuid, uuid, text) from public, anon, authenticated;
grant execute on function move_tree(uuid, uuid, text) to service_role;

-- Deletes a tree (setup only: structure_locked otherwise), renumbers the rest 1..n and returns the deleted
-- tree's photo_path (null: no photo or no such tree) so the caller can remove the Storage object.
create function delete_tree(p_round_id uuid, p_tree_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_path text;
  v_found boolean;
begin
  perform assert_structure_editable(p_round_id);
  delete from tree where id = p_tree_id and round_id = p_round_id returning photo_path into v_path;
  v_found := found;
  if v_found then
    -- Two steps through negative values (UNIQUE is checked per row); highest old position becomes the least negative
    update tree set position = -position where round_id = p_round_id;
    update tree t set position = r.rn
    from (select id, row_number() over (order by position desc)::int as rn from tree where round_id = p_round_id) r
    where t.id = r.id;
  end if;
  return v_path;
end;
$$;
revoke execute on function delete_tree(uuid, uuid) from public, anon, authenticated;
grant execute on function delete_tree(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Criteria (setup only, structure_locked otherwise)
-- ---------------------------------------------------------------------------------------------

create function add_criterion(p_round_id uuid, p_name text) returns rating_criteria
language plpgsql security definer set search_path = public as $$
declare
  v_criterion rating_criteria;
begin
  perform assert_structure_editable(p_round_id);
  insert into rating_criteria (round_id, name, position)
  values (p_round_id, p_name, coalesce((select max(position) from rating_criteria where round_id = p_round_id), 0) + 1)
  returning * into v_criterion;
  return v_criterion;
end;
$$;
revoke execute on function add_criterion(uuid, text) from public, anon, authenticated;
grant execute on function add_criterion(uuid, text) to service_role;

create function move_criterion(p_round_id uuid, p_criterion_id uuid, p_direction text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
  v_from int;
  v_to int;
begin
  perform assert_structure_editable(p_round_id);
  if p_direction not in ('up', 'down') then
    return false;
  end if;
  select array_agg(id order by position, id) into v_ids from rating_criteria where round_id = p_round_id;
  v_from := array_position(v_ids, p_criterion_id);
  if v_from is null then
    return false;
  end if;
  v_to := case when p_direction = 'up' then v_from - 1 else v_from + 1 end;
  if v_to < 1 or v_to > array_length(v_ids, 1) then
    return false;
  end if;
  -- Positions are 1..n gapless: swap by array index (no UNIQUE on criteria positions)
  update rating_criteria set position = v_to where id = v_ids[v_from];
  update rating_criteria set position = v_from where id = v_ids[v_to];
  return true;
end;
$$;
revoke execute on function move_criterion(uuid, uuid, text) from public, anon, authenticated;
grant execute on function move_criterion(uuid, uuid, text) to service_role;

-- {ok:true} (also when the criterion doesn't exist) | {ok:false, reason}. rating_value rows follow via cascade.
create function delete_criterion(p_round_id uuid, p_criterion_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  perform assert_structure_editable(p_round_id);
  if not exists (select 1 from rating_criteria where id = p_criterion_id and round_id = p_round_id) then
    return jsonb_build_object('ok', true);
  end if;
  select count(*)::int into v_count from rating_criteria where round_id = p_round_id;
  if v_count = 1 then
    return jsonb_build_object('ok', false, 'reason', 'Mindestens ein Kriterium wird gebraucht.');
  end if;

  delete from rating_criteria where id = p_criterion_id and round_id = p_round_id;
  update rating_criteria c set position = r.rn
  from (select id, row_number() over (order by position, id)::int as rn from rating_criteria where round_id = p_round_id) r
  where c.id = r.id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function delete_criterion(uuid, uuid) from public, anon, authenticated;
grant execute on function delete_criterion(uuid, uuid) to service_role;

-- Replaces ALL criteria (p_criteria: [{name, weight}, ...]). Only while nobody has rated (it would delete
-- rating values via cascade). FOR UPDATE: serialized with status changes and ratings being saved.
-- Returns {ok:true} | {ok:false, reason}.
create function apply_preset(p_round_id uuid, p_criteria jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_status round_status;
begin
  select status into v_status from round where id = p_round_id for update;
  if v_status is distinct from 'setup' then
    raise exception 'structure_locked' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from rating r join participant p on p.id = r.participant_id where p.round_id = p_round_id
  ) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'Es gibt schon Bewertungen. Das Bewertungssystem lässt sich nur ändern, solange noch niemand bewertet hat.'
    );
  end if;

  delete from rating_criteria where round_id = p_round_id;
  insert into rating_criteria (round_id, name, weight, position)
  select p_round_id, e.item ->> 'name', coalesce((e.item ->> 'weight')::smallint, 1), e.ord::int
  from jsonb_array_elements(coalesce(p_criteria, '[]'::jsonb)) with ordinality as e(item, ord);
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function apply_preset(uuid, jsonb) from public, anon, authenticated;
grant execute on function apply_preset(uuid, jsonb) to service_role;
