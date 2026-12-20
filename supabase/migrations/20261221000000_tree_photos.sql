-- Several photos per tree, added by the organizer and by guests: at most 3 per tree in total
-- (LIMITS.treePhotos in src/lib/limits.ts; src/server/sql/tree-photos.test.ts checks both agree).
--
-- Additive: this migration runs while the previous app version still reads and writes tree.photo_path.
-- The column stays untouched here and is dropped in a later release (two deploys, see AGENTS.md).
-- The new app version no longer reads or writes it.

create table tree_photo (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references round (id) on delete cascade,
  tree_id uuid not null references tree (id) on delete cascade,
  -- Who uploaded it; null = the organizer. Never shown, only used to let guests delete their own photos.
  participant_id uuid references participant (id) on delete cascade,
  -- Path in the bucket tree-photos: <roundId>/<treeId>/<uuid>.jpg
  path text not null unique,
  created_at timestamptz not null default now()
);
create index tree_photo_round_id_idx on tree_photo (round_id);
-- The oldest photo of a tree is its title photo
create index tree_photo_tree_id_idx on tree_photo (tree_id, created_at);
create index tree_photo_participant_id_idx on tree_photo (participant_id);

alter table tree_photo enable row level security;
revoke all on table tree_photo from public, anon, authenticated;
grant all on table tree_photo to service_role;

-- The photos trees have today become organizer photos. Safe to run again (e.g. for photos the previous
-- version added between this migration and the deploy): known paths are skipped.
insert into tree_photo (round_id, tree_id, path)
select round_id, id, photo_path from tree where photo_path is not null
on conflict (path) do nothing;

-- Adds a confirmed upload to a tree and returns the photo's id. Raises (SQLSTATE P0001):
--   tree_gone        no such tree in this round
--   participant_gone the guest is not (or no longer) part of this round
--   round_finished   the round is finished
--   photo_limit      the tree already has 3 photos
-- The tree row is locked (FOR NO KEY UPDATE: ratings referencing the tree are not blocked), so two uploads
-- confirmed at the same time can't both become the third photo. The round row is locked FOR SHARE first,
-- like save_rating: set_round_status waits, so no photo slips in after the round was finished.
-- A path that is already stored returns the existing id (a confirmation sent twice), before any other check.
create function add_tree_photo(p_round_id uuid, p_tree_id uuid, p_participant_id uuid, p_path text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_status round_status;
  v_id uuid;
begin
  select status into v_status from round where id = p_round_id for share;
  if not found then
    raise exception 'tree_gone' using errcode = 'P0001';
  end if;
  perform 1 from tree where id = p_tree_id and round_id = p_round_id for no key update;
  if not found then
    raise exception 'tree_gone' using errcode = 'P0001';
  end if;

  select id into v_id from tree_photo where path = p_path and tree_id = p_tree_id and round_id = p_round_id;
  if v_id is not null then
    return v_id;
  end if;

  if p_participant_id is not null
    and not exists (select 1 from participant where id = p_participant_id and round_id = p_round_id) then
    raise exception 'participant_gone' using errcode = 'P0001';
  end if;
  if v_status = 'finished' then
    raise exception 'round_finished' using errcode = 'P0001';
  end if;
  if (select count(*) from tree_photo where tree_id = p_tree_id) >= 3 then
    raise exception 'photo_limit' using errcode = 'P0001';
  end if;

  insert into tree_photo (round_id, tree_id, participant_id, path)
  values (p_round_id, p_tree_id, p_participant_id, p_path)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function add_tree_photo(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function add_tree_photo(uuid, uuid, uuid, text) to service_role;

-- purge_expired collects the photo paths from tree_photo now (all photos, also the guests'), so the caller
-- removes every object of the purged rounds. Same signature and result shape as before.
create or replace function purge_expired(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_cutoff timestamptz := p_now - interval '90 days';
  v_paths text[];
  v_rounds int;
  v_sessions int;
begin
  select coalesce(array_agg(p.path), '{}') into v_paths
  from tree_photo p join round r on r.id = p.round_id
  where r.created_at <= v_cutoff;

  delete from round where created_at <= v_cutoff;
  get diagnostics v_rounds = row_count;
  delete from session where expires_at < p_now;
  get diagnostics v_sessions = row_count;

  return jsonb_build_object('rounds', v_rounds, 'sessions', v_sessions, 'photoPaths', to_jsonb(v_paths));
end;
$$;
revoke execute on function purge_expired(timestamptz) from public, anon, authenticated;
grant execute on function purge_expired(timestamptz) to service_role;
