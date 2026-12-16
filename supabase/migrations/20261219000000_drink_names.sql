-- Optional names of the beer and schnaps served at a tree ("Welches Bier?" / "Welcher Schnaps?"), per rating,
-- at most 60 characters each. Shown only after the round, per tree, without names.
-- Backward compatible: the new save_rating parameters have defaults.

alter table rating add column beer_name text check (char_length(beer_name) <= 60);
alter table rating add column schnaps_name text check (char_length(schnaps_name) <= 60);

-- Same as in 20261218000000_hb_club.sql, plus p_beer_name / p_schnaps_name (empty string = none).
drop function save_rating(uuid, uuid, uuid, int, text, jsonb, int, int);
create function save_rating(
  p_round_id uuid,
  p_participant_id uuid,
  p_tree_id uuid,
  p_shown_position int,
  p_praise text,
  p_values jsonb,
  p_beer int default null,
  p_schnaps int default null,
  p_beer_name text default null,
  p_schnaps_name text default null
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
  if char_length(p_beer_name) > 60 or char_length(p_schnaps_name) > 60 then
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

  insert into rating (participant_id, tree_id, praise, beer, schnaps, beer_name, schnaps_name)
  values (p_participant_id, p_tree_id, p_praise, p_beer, p_schnaps, nullif(p_beer_name, ''), nullif(p_schnaps_name, ''))
  on conflict (participant_id, tree_id)
  do update set
    praise = excluded.praise, beer = excluded.beer, schnaps = excluded.schnaps,
    beer_name = excluded.beer_name, schnaps_name = excluded.schnaps_name, updated_at = now()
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
revoke execute on function save_rating(uuid, uuid, uuid, int, text, jsonb, int, int, text, text) from public, anon, authenticated;
grant execute on function save_rating(uuid, uuid, uuid, int, text, jsonb, int, int, text, text) to service_role;

-- load_round_ratings additionally returns beerName / schnapsName (null when not given).
create or replace function load_round_ratings(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'participantId', r.participant_id, 'treeId', r.tree_id, 'values', v.vals, 'beer', r.beer, 'schnaps', r.schnaps,
      'beerName', r.beer_name, 'schnapsName', r.schnaps_name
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
