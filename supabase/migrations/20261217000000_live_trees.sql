-- Trees can be entered while the round runs (live trees).
--   * set_round_status: starting no longer needs a tree, only at least one criterion (canTransition in rules.ts).
--   * add_tree: refused once the round is finished (raise 'round_finished', SQLSTATE P0001, canAddTree in rules.ts).
-- Backward compatible: the previous app version only meets a looser start rule and one extra lock.
-- Signatures and return types are unchanged, so the generated types stay as they are.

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
  if p_to = 'active' and not exists (select 1 from rating_criteria where round_id = p_round_id) then
    return jsonb_build_object('ok', false, 'reason', 'Leg zuerst mindestens ein Bewertungskriterium an.');
  end if;

  update round set status = p_to where id = p_round_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function set_round_status(uuid, round_status) from public, anon, authenticated;
grant execute on function set_round_status(uuid, round_status) to service_role;

-- p_fields: {name, species?, heightCm?, description?, photoPath?}. Appended as the last position while the round
-- is in setup or active; raises round_finished once it is finished.
create or replace function add_tree(p_round_id uuid, p_fields jsonb) returns tree
language plpgsql security definer set search_path = public as $$
declare
  v_tree tree;
  v_status round_status;
begin
  -- Serializes with other tree changes of this round (they all renumber or append positions) and with
  -- set_round_status (FOR UPDATE), so no tree slips in after the round was finished.
  select status into v_status from round where id = p_round_id for no key update;
  if v_status = 'finished' then
    raise exception 'round_finished' using errcode = 'P0001';
  end if;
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
