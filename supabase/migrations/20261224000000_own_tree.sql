-- "Das ist mein Baum": a guest marks the one tree that is their own. They don't rate it, it counts as visited,
-- and a rating they already gave it stays stored but no longer counts (taking the mark back restores it).
-- Additive: a new column and function; load_round_ratings and tree_praise keep signature and keys.
alter table participant add column own_tree_id uuid references tree(id) on delete set null;
create index participant_own_tree_id_idx on participant (own_tree_id);

-- p_tree_id null takes the mark back. The round row is locked FOR SHARE like in save_rating: ending the
-- round either commits first and is seen here, or waits.
create function set_own_tree(p_round_id uuid, p_participant_id uuid, p_tree_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_status round_status;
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
  if p_tree_id is not null and not exists (select 1 from tree where id = p_tree_id and round_id = p_round_id) then
    return jsonb_build_object('ok', false, 'reason', 'tree_gone');
  end if;
  update participant set own_tree_id = p_tree_id where id = p_participant_id and round_id = p_round_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'tree_gone');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function set_own_tree(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function set_own_tree(uuid, uuid, uuid) to service_role;

-- Same as in 20261223000000_rating_times.sql, without the ratings guests gave their own tree.
create or replace function load_round_ratings(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'participantId', r.participant_id, 'treeId', r.tree_id, 'values', v.vals, 'beer', r.beer, 'schnaps', r.schnaps,
      'beerName', r.beer_name, 'schnapsName', r.schnaps_name, 'createdAt', r.created_at, 'updatedAt', r.updated_at
    )
    order by r.id
  ), '[]'::jsonb)
  from rating r
  join tree t on t.id = r.tree_id
  join participant p on p.id = r.participant_id
  cross join lateral (
    select jsonb_object_agg(rv.criterion_id::text, rv.value) as vals
    from rating_value rv where rv.rating_id = r.id
  ) v
  where t.round_id = p_round_id and v.vals is not null and p.own_tree_id is distinct from r.tree_id;
$$;
revoke execute on function load_round_ratings(uuid) from public, anon, authenticated;
grant execute on function load_round_ratings(uuid) to service_role;

-- Same as in 20261215010000_read_helpers.sql, without praise guests wrote about their own tree.
create or replace function tree_praise(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(x.tree_id::text, x.texts), '{}'::jsonb)
  from (
    select r.tree_id, jsonb_agg(r.praise order by r.id) as texts
    from rating r
    join tree t on t.id = r.tree_id
    join participant p on p.id = r.participant_id
    where t.round_id = p_round_id and r.praise is not null and r.praise <> ''
      and p.own_tree_id is distinct from r.tree_id
    group by r.tree_id
  ) x;
$$;
revoke execute on function tree_praise(uuid) from public, anon, authenticated;
grant execute on function tree_praise(uuid) to service_role;
