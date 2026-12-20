-- Statistics at the end of a round ("Am schnellsten fertig", drinks over the evening) need to know when each
-- rating was created and last saved. Additive: same signature, every existing key stays, two keys more.

-- Same as in 20261219000000_drink_names.sql, plus createdAt / updatedAt (timestamptz as ISO text).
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
  cross join lateral (
    select jsonb_object_agg(rv.criterion_id::text, rv.value) as vals
    from rating_value rv where rv.rating_id = r.id
  ) v
  where t.round_id = p_round_id and v.vals is not null;
$$;
revoke execute on function load_round_ratings(uuid) from public, anon, authenticated;
grant execute on function load_round_ratings(uuid) to service_role;
