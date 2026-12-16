-- HB-Club sheet: optional bonus criteria (+0.1 per star on top of the main score) and the guest's drink
-- count at rating time.
--   * rating_criteria.bonus: bonus criteria are optional for guests and don't count for completeness.
--   * rating.beer / rating.schnaps: cumulative drinks consumed when the rating was saved (0..99, nullable).
-- Additive and backward compatible: new function parameters have defaults, so the previously deployed code
-- (which doesn't send them) keeps working.

alter table rating_criteria add column bonus boolean not null default false;
alter table rating add column beer smallint check (beer between 0 and 99);
alter table rating add column schnaps smallint check (schnaps between 0 and 99);

-- Round plus its criteria (p_criteria: [{name, weight, bonus?}, ...], positions 1..n). Returns null when the
-- code is taken (the caller retries with a new code, up to 5 times).
create or replace function create_round(p_code text, p_name text, p_description text, p_pin_hash text, p_criteria jsonb)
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

  insert into rating_criteria (round_id, name, weight, bonus, position)
  select
    v_round.id,
    e.item ->> 'name',
    coalesce((e.item ->> 'weight')::smallint, 1),
    coalesce((e.item ->> 'bonus')::boolean, false),
    e.ord::int
  from jsonb_array_elements(coalesce(p_criteria, '[]'::jsonb)) with ordinality as e(item, ord);

  return v_round;
end;
$$;
revoke execute on function create_round(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function create_round(text, text, text, text, jsonb) to service_role;

-- Replaces ALL criteria (p_criteria: [{name, weight, bonus?}, ...]). Only while nobody has rated (it would
-- delete rating values via cascade). FOR UPDATE: serialized with status changes and ratings being saved.
-- Returns {ok:true} | {ok:false, reason}.
create or replace function apply_preset(p_round_id uuid, p_criteria jsonb) returns jsonb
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
  insert into rating_criteria (round_id, name, weight, bonus, position)
  select
    p_round_id,
    e.item ->> 'name',
    coalesce((e.item ->> 'weight')::smallint, 1),
    coalesce((e.item ->> 'bonus')::boolean, false),
    e.ord::int
  from jsonb_array_elements(coalesce(p_criteria, '[]'::jsonb)) with ordinality as e(item, ord);
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function apply_preset(uuid, jsonb) from public, anon, authenticated;
grant execute on function apply_preset(uuid, jsonb) to service_role;

-- New signature with p_bonus: the old two-argument function would make calls with two arguments ambiguous.
drop function add_criterion(uuid, text);
create function add_criterion(p_round_id uuid, p_name text, p_bonus boolean default false) returns rating_criteria
language plpgsql security definer set search_path = public as $$
declare
  v_criterion rating_criteria;
begin
  perform assert_structure_editable(p_round_id);
  insert into rating_criteria (round_id, name, bonus, position)
  values (
    p_round_id,
    p_name,
    coalesce(p_bonus, false),
    coalesce((select max(position) from rating_criteria where round_id = p_round_id), 0) + 1
  )
  returning * into v_criterion;
  return v_criterion;
end;
$$;
revoke execute on function add_criterion(uuid, text, boolean) from public, anon, authenticated;
grant execute on function add_criterion(uuid, text, boolean) to service_role;

-- Starting needs at least one main (non-bonus) criterion.
create or replace function set_round_status(p_round_id uuid, p_to round_status) returns jsonb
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
  if p_to = 'active' and not exists (select 1 from rating_criteria where round_id = p_round_id and not bonus) then
    return jsonb_build_object('ok', false, 'reason', 'Leg zuerst mindestens ein Bewertungskriterium an.');
  end if;

  update round set status = p_to where id = p_round_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function set_round_status(uuid, round_status) from public, anon, authenticated;
grant execute on function set_round_status(uuid, round_status) to service_role;

-- A guest saves the rating for the tree shown as number p_shown_position. p_values: {criterionId: 1..5}.
-- Every current main criterion needs a whole number 1..5; bonus criteria are optional, but a key that is
-- present must be a whole number 1..5 too. p_beer / p_schnaps: null or a whole number 0..99. Anything else
-- gives 'incomplete'. Values of other rounds' criteria are ignored.
-- Round row FOR SHARE: a status change (FOR UPDATE) or reorder (FOR NO KEY UPDATE) either commits first and
-- is seen here, or waits until this rating is committed. Guests saving at the same time don't block each other.
-- Returns {ok:true, position, total} | {ok:false, reason: paused|finished|tree_gone|moved|incomplete}
drop function save_rating(uuid, uuid, uuid, int, text, jsonb);
create function save_rating(
  p_round_id uuid,
  p_participant_id uuid,
  p_tree_id uuid,
  p_shown_position int,
  p_praise text,
  p_values jsonb,
  p_beer int default null,
  p_schnaps int default null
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

  if p_beer is not null and p_beer not between 0 and 99 then
    return jsonb_build_object('ok', false, 'reason', 'incomplete');
  end if;
  if p_schnaps is not null and p_schnaps not between 0 and 99 then
    return jsonb_build_object('ok', false, 'reason', 'incomplete');
  end if;

  -- Main criteria: required, whole number 1..5. Bonus criteria: optional, but valid when the key is present.
  if exists (
    select 1
    from rating_criteria c
    cross join lateral (
      select case when jsonb_typeof(p_values -> c.id::text) = 'number' then (p_values ->> c.id::text)::numeric end as n
    ) v
    where c.round_id = p_round_id
      and (not c.bonus or p_values ? c.id::text)
      and (v.n is null or v.n not between 1 and 5 or v.n <> trunc(v.n))
  ) then
    return jsonb_build_object('ok', false, 'reason', 'incomplete');
  end if;

  insert into rating (participant_id, tree_id, praise, beer, schnaps)
  values (p_participant_id, p_tree_id, p_praise, p_beer, p_schnaps)
  on conflict (participant_id, tree_id)
  do update set praise = excluded.praise, beer = excluded.beer, schnaps = excluded.schnaps, updated_at = now()
  returning id into v_rating_id;

  delete from rating_value where rating_id = v_rating_id;
  insert into rating_value (rating_id, criterion_id, value)
  select v_rating_id, c.id, (p_values ->> c.id::text)::numeric::smallint
  from rating_criteria c
  where c.round_id = p_round_id and p_values ? c.id::text;

  select count(*)::int into v_total from tree where round_id = p_round_id;
  return jsonb_build_object('ok', true, 'position', v_position, 'total', v_total);
end;
$$;
revoke execute on function save_rating(uuid, uuid, uuid, int, text, jsonb, int, int) from public, anon, authenticated;
grant execute on function save_rating(uuid, uuid, uuid, int, text, jsonb, int, int) to service_role;

-- Number of main-criterion values per rating (bonus values don't count for completeness).
create or replace function rating_value_counts(p_round_id uuid, p_participant_id uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('participantId', r.participant_id, 'treeId', r.tree_id, 'valueCount', c.n)
    order by r.id
  ), '[]'::jsonb)
  from rating r
  join participant p on p.id = r.participant_id
  cross join lateral (
    select count(*)::int as n
    from rating_value rv join rating_criteria rc on rc.id = rv.criterion_id
    where rv.rating_id = r.id and not rc.bonus
  ) c
  where p.round_id = p_round_id and (p_participant_id is null or r.participant_id = p_participant_id);
$$;
revoke execute on function rating_value_counts(uuid, uuid) from public, anon, authenticated;
grant execute on function rating_value_counts(uuid, uuid) to service_role;

-- Every rating of the round with its values and drink counts:
-- [{participantId, treeId, values: {criterionId: 1..5}, beer, schnaps}, ...] (beer/schnaps null when not given).
create or replace function load_round_ratings(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'participantId', r.participant_id, 'treeId', r.tree_id, 'values', v.vals, 'beer', r.beer, 'schnaps', r.schnaps
    )
    order by r.id
  ), '[]'::jsonb)
  from rating r
  join tree t on t.id = r.tree_id
  cross join lateral (
    select jsonb_object_agg(rv.criterion_id::text, rv.value) as vals
    from rating_value rv where rv.rating_id = r.id
  ) v
  where t.round_id = p_round_id and v.vals is not null;
$$;
revoke execute on function load_round_ratings(uuid) from public, anon, authenticated;
grant execute on function load_round_ratings(uuid) to service_role;
