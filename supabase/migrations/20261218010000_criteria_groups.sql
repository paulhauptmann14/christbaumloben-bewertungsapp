-- Main and bonus criteria are shown as two lists; keep their positions grouped (main 1..m, bonus m+1..n).
--   * add_criterion: a new main criterion goes before the bonus criteria, a bonus one at the end.
--   * move_criterion: swaps only with the neighbour of the same group.
--   * delete_criterion: refuses to delete the last main criterion (bonus criteria may all go).
-- Signatures and return types are unchanged; backward compatible.

-- Renumbers 1..n: main criteria first, each group in its current order. Internal, no grants.
create function renumber_criteria(p_round_id uuid) returns void
language sql security definer set search_path = public as $$
  update rating_criteria c set position = r.rn
  from (
    select id, row_number() over (order by bonus, position, id)::int as rn
    from rating_criteria where round_id = p_round_id
  ) r
  where c.id = r.id;
$$;
revoke execute on function renumber_criteria(uuid) from public, anon, authenticated;

create or replace function add_criterion(p_round_id uuid, p_name text, p_bonus boolean default false) returns rating_criteria
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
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
  returning id into v_id;
  perform renumber_criteria(p_round_id);
  select * into v_criterion from rating_criteria where id = v_id;
  return v_criterion;
end;
$$;
revoke execute on function add_criterion(uuid, text, boolean) from public, anon, authenticated;
grant execute on function add_criterion(uuid, text, boolean) to service_role;

create or replace function move_criterion(p_round_id uuid, p_criterion_id uuid, p_direction text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_bonus boolean;
  v_ids uuid[];
  v_positions int[];
  v_from int;
  v_to int;
begin
  perform assert_structure_editable(p_round_id);
  if p_direction not in ('up', 'down') then
    return false;
  end if;
  select bonus into v_bonus from rating_criteria where id = p_criterion_id and round_id = p_round_id;
  if not found then
    return false;
  end if;
  perform renumber_criteria(p_round_id);
  -- Only the criterion's own group: main criteria never swap with bonus ones
  select array_agg(id order by position, id), array_agg(position order by position, id)
  into v_ids, v_positions
  from rating_criteria where round_id = p_round_id and bonus = v_bonus;
  v_from := array_position(v_ids, p_criterion_id);
  v_to := case when p_direction = 'up' then v_from - 1 else v_from + 1 end;
  if v_to < 1 or v_to > array_length(v_ids, 1) then
    return false;
  end if;
  update rating_criteria set position = v_positions[v_to] where id = v_ids[v_from];
  update rating_criteria set position = v_positions[v_from] where id = v_ids[v_to];
  return true;
end;
$$;
revoke execute on function move_criterion(uuid, uuid, text) from public, anon, authenticated;
grant execute on function move_criterion(uuid, uuid, text) to service_role;

-- {ok:true} (also when the criterion doesn't exist) | {ok:false, reason}. rating_value rows follow via cascade.
create or replace function delete_criterion(p_round_id uuid, p_criterion_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_bonus boolean;
  v_main int;
begin
  perform assert_structure_editable(p_round_id);
  select bonus into v_bonus from rating_criteria where id = p_criterion_id and round_id = p_round_id;
  if not found then
    return jsonb_build_object('ok', true);
  end if;
  select count(*)::int into v_main from rating_criteria where round_id = p_round_id and not bonus;
  if not v_bonus and v_main = 1 then
    return jsonb_build_object('ok', false, 'reason', 'Mindestens ein Kriterium wird gebraucht.');
  end if;

  delete from rating_criteria where id = p_criterion_id and round_id = p_round_id;
  perform renumber_criteria(p_round_id);
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function delete_criterion(uuid, uuid) from public, anon, authenticated;
grant execute on function delete_criterion(uuid, uuid) to service_role;
