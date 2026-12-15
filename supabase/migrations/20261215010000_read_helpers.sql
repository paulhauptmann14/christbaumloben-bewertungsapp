-- Read helpers. PostgREST returns at most 1000 rows per request (10 trees x 20 guests x 6 criteria already
-- exceeds that), so everything that aggregates over all ratings of a round is computed in the database and
-- returned as ONE jsonb value. Same conventions as the init migration (security definer, service_role only).

-- Every rating of the round with its values: [{participantId, treeId, values: {criterionId: 1..5}}, ...].
-- Ratings without values are left out (they don't count for results).
create function load_round_ratings(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('participantId', r.participant_id, 'treeId', r.tree_id, 'values', v.vals)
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

-- Number of values per rating: [{participantId, treeId, valueCount}, ...] for the whole round, or for one guest
-- (p_participant_id, must belong to the round). Ratings without values appear with 0.
create function rating_value_counts(p_round_id uuid, p_participant_id uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('participantId', r.participant_id, 'treeId', r.tree_id, 'valueCount', c.n)
    order by r.id
  ), '[]'::jsonb)
  from rating r
  join participant p on p.id = r.participant_id
  cross join lateral (select count(*)::int as n from rating_value rv where rv.rating_id = r.id) c
  where p.round_id = p_round_id and (p_participant_id is null or r.participant_id = p_participant_id);
$$;
revoke execute on function rating_value_counts(uuid, uuid) from public, anon, authenticated;
grant execute on function rating_value_counts(uuid, uuid) to service_role;

-- Praise per tree without any reference to the author: {treeId: [text, ...]}. Ordered by the random rating id
-- so the order doesn't reveal who wrote what.
create function tree_praise(p_round_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(x.tree_id::text, x.texts), '{}'::jsonb)
  from (
    select r.tree_id, jsonb_agg(r.praise order by r.id) as texts
    from rating r join tree t on t.id = r.tree_id
    where t.round_id = p_round_id and r.praise is not null and r.praise <> ''
    group by r.tree_id
  ) x;
$$;
revoke execute on function tree_praise(uuid) from public, anon, authenticated;
grant execute on function tree_praise(uuid) to service_role;
