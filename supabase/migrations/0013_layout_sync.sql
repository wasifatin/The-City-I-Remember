alter table public.user_world_layouts add column if not exists scene_transforms jsonb;

-- Serialize changes per account. A stale client must reload before overwriting another device.
create or replace function public.commit_world_layout(
  account_id uuid, expected_version timestamptz, layout_data jsonb, clear_memories boolean
) returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  owner_id uuid := auth.uid();
  current_version timestamptz;
  new_version timestamptz;
  paths text[];
begin
  if owner_id is null or owner_id is distinct from account_id then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  select updated_at into current_version from public.user_world_layouts where user_id = owner_id for update;
  if current_version is distinct from expected_version then
    raise exception 'Layout changed on another device';
  end if;
  if clear_memories then
    select array_agg(m.storage_path) into paths from public.media m
      join public.memories s on s.id = m.memory_id where s.user_id = owner_id;
    delete from public.memories where user_id = owner_id;
    if exists(select from public.memories where user_id = owner_id) then
      raise exception 'Could not clear memories';
    end if;
  end if;
  new_version := clock_timestamp();
  insert into public.user_world_layouts
    (user_id, starter_plot, custom_plots, custom_bridges, world_elements, building_positions, scene_transforms, updated_at)
  values (owner_id, layout_data->'starterPlot', layout_data->'customPlots', layout_data->'customBridges',
    layout_data->'worldElements', layout_data->'buildingPositions', layout_data->'sceneTransforms', new_version)
  on conflict (user_id) do update set
    starter_plot = excluded.starter_plot, custom_plots = excluded.custom_plots,
    custom_bridges = excluded.custom_bridges, world_elements = excluded.world_elements,
    building_positions = excluded.building_positions, scene_transforms = excluded.scene_transforms,
    updated_at = excluded.updated_at;
  return jsonb_build_object('version', new_version, 'paths', paths);
end;
$$;
revoke execute on function public.commit_world_layout(uuid,timestamptz,jsonb,boolean) from public;
grant execute on function public.commit_world_layout(uuid,timestamptz,jsonb,boolean) to authenticated;
